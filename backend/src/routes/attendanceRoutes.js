const express = require('express')
const { z } = require('zod')
const { getDb } = require('../db/connection')
const { authenticate, authorizeRoles } = require('../middleware/auth')
const { validateBody } = require('../middleware/validate')
const { AppError, asyncHandler } = require('../utils/errors')
const { uid } = require('../utils/ids')
const { today, nowIso } = require('../utils/dates')
const { recordAudit } = require('../utils/audit')

const router = express.Router()

const dateSchema = z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD format for date.')
const statusSchema = z.enum(['present', 'absent'])

const studentAttendanceSchema = z.object({
  classId: z.string().trim().min(1, 'Class is required.'),
  date: dateSchema,
  records: z
    .array(z.object({ studentId: z.string().trim().min(1), status: statusSchema, automatic: z.boolean().optional() }))
    .min(1, 'Select attendance status for at least one student.'),
})

const teacherAttendanceSchema = z.object({
  date: dateSchema,
  records: z
    .array(z.object({ teacherId: z.string().trim().min(1), status: statusSchema, automatic: z.boolean().optional() }))
    .min(1, 'Select attendance status for at least one teacher.'),
})

const hodAttendanceSchema = z.object({
  date: dateSchema,
  records: z
    .array(z.object({ hodId: z.string().trim().min(1), status: statusSchema, automatic: z.boolean().optional() }))
    .min(1, 'Select attendance status for at least one HOD.'),
})

// A reviewer may approve leave after the marker loaded the roster.
function checkDefaultMarks(db, records, idKey, date) {
  const approved = db.prepare(`SELECT 1 FROM leave_requests WHERE applicant_id = ?
    AND status = 'approved' AND ? BETWEEN start_date AND end_date`)
  for (const record of records) {
    if (record.automatic && approved.get(record[idKey], date)) {
      throw new AppError(409, 'Leave was approved since you loaded attendance. Review the flagged entries before submitting.')
    }
  }
}

function assertNotFutureDate(dateStr) {
  if (dateStr > today()) {
    throw new AppError(400, 'Attendance cannot be marked for a future date.')
  }
}

function appendDateFilters(conditions, params, column, { date, from, to }) {
  if (date) {
    conditions.push(`${column} = ?`)
    params.push(String(date))
  } else {
    if (from) {
      conditions.push(`${column} >= ?`)
      params.push(String(from))
    }
    if (to) {
      conditions.push(`${column} <= ?`)
      params.push(String(to))
    }
  }
}

function computePct(present, total) {
  return total > 0 ? Math.round((present / total) * 1000) / 10 : 0
}

// Count only recorded days. Leave is context for a mark, never attendance credit.
function approvedLeaveJoin(alias) {
  return `LEFT JOIN leave_requests lr ON lr.applicant_id = ${alias}.user_id
    AND lr.status = 'approved' AND ${alias}.attendance_date BETWEEN lr.start_date AND lr.end_date`
}

function sendSummary(res, items) {
  const totals = { workingDays: 0, presentDays: 0, absentDays: 0, approvedLeaveDays: 0, onDutyDays: 0 }
  for (const row of items) {
    for (const field of Object.keys(totals)) totals[field] += row[field]
  }
  totals.percentage = computePct(totals.presentDays, totals.workingDays)
  return res.json({ totals, items })
}

router.use(authenticate)

// ---------------- STUDENT ATTENDANCE ----------------
router.get(
  '/students',
  asyncHandler(async (req, res) => {
    const db = getDb()
    const { classId, departmentId, date, from, to } = req.query
    const conditions = []
    const params = []

    if (req.user.role === 'student') {
      conditions.push('sa.user_id = ?')
      params.push(req.user.id)
    } else if (req.user.role === 'teacher') {
      if (classId) {
        const cls = db.prepare('SELECT id, department_id, advisor_id, co_advisor_id FROM classes WHERE id = ?').get(String(classId))
        if (!cls) throw new AppError(404, 'Class not found.')
        if (cls.department_id !== req.user.departmentId || (cls.advisor_id !== req.user.id && cls.co_advisor_id !== req.user.id)) {
          throw new AppError(403, 'You are not assigned to this class.')
        }
        conditions.push('sa.class_id = ?')
        params.push(cls.id)
      } else {
        conditions.push('sa.class_id IN (SELECT id FROM classes WHERE department_id = ? AND (advisor_id = ? OR co_advisor_id = ?))')
        params.push(req.user.departmentId, req.user.id, req.user.id)
      }
    } else if (req.user.role === 'hod') {
      if (!req.user.departmentId) return res.json([])
      conditions.push('sa.department_id = ?')
      params.push(req.user.departmentId)
      if (classId) {
        conditions.push('sa.class_id = ?')
        params.push(String(classId))
      }
    } else {
      if (departmentId) {
        conditions.push('sa.department_id = ?')
        params.push(String(departmentId))
      }
      if (classId) {
        conditions.push('sa.class_id = ?')
        params.push(String(classId))
      }
    }

    appendDateFilters(conditions, params, 'sa.attendance_date', { date, from, to })
    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''

    const rows = db
      .prepare(`
        SELECT sa.*,
               CASE WHEN lr.leave_type = 'On Duty (OD)' THEN 'On Duty' WHEN lr.id IS NOT NULL THEN 'Approved Leave' END AS indicator,
               u.name AS student_name,
               s.register_no,
               c.name AS class_name,
               c.year AS class_year,
               c.section AS class_section,
               m.name AS marked_by_name
        FROM student_attendance sa
        ${approvedLeaveJoin('sa')}
        JOIN users u ON u.id = sa.user_id
        JOIN students s ON s.user_id = sa.user_id
        LEFT JOIN classes c ON c.id = sa.class_id
        LEFT JOIN users m ON m.id = sa.marked_by
        ${whereClause}
        ORDER BY sa.attendance_date DESC, s.register_no ASC
      `)
      .all(...params)

    res.json(
      rows.map((r) => ({
        id: r.id,
        classId: r.class_id,
        className: r.class_name || '',
        year: r.class_year || '',
        section: r.class_section || '',
        departmentId: r.department_id,
        userId: r.user_id,
        studentName: r.student_name,
        registerNo: r.register_no,
        attendanceDate: r.attendance_date,
        status: r.status,
        indicator: r.indicator,
        markedBy: r.marked_by,
        markedByName: r.marked_by_name || '',
        markedByRole: r.marked_by_role,
        createdAt: r.created_at,
      })),
    )
  }),
)

router.post(
  '/students',
  authorizeRoles('teacher'),
  validateBody(studentAttendanceSchema),
  asyncHandler(async (req, res) => {
    const { classId, date, records } = req.body
    assertNotFutureDate(date)
    const db = getDb()

    const cls = db.prepare("SELECT * FROM classes WHERE id = ? AND status = 'active'").get(classId)
    if (!cls) throw new AppError(404, 'Active class not found.')

    const isAdvisor = cls.advisor_id === req.user.id
    const isCoAdvisor = cls.co_advisor_id === req.user.id
    if (cls.department_id !== req.user.departmentId || (!isAdvisor && !isCoAdvisor)) {
      throw new AppError(403, 'Only the assigned Class Advisor or Co-Advisor can mark attendance for this class.')
    }

    const markedByRole = isAdvisor ? 'advisor' : 'co_advisor'
    const now = nowIso()

    const eligibleStudents = new Map(
      db
        .prepare(`
          SELECT u.id, u.name
          FROM users u
          JOIN students s ON s.user_id = u.id
          WHERE u.role = 'student' AND u.active = 1
            AND NOT EXISTS (SELECT 1 FROM student_academic_records r WHERE r.student_id=s.user_id AND r.status='graduated')
            AND (s.class_id = ? OR (s.class_id IS NULL AND u.department_id = ? AND s.year = ? AND s.section = ?))
        `)
        .all(cls.id, cls.department_id, cls.year, cls.section)
        .map((r) => [r.id, r]),
    )

    const seen = new Set()
    for (const rec of records) {
      if (seen.has(rec.studentId)) {
        throw new AppError(400, 'Duplicate student entry in attendance payload.')
      }
      seen.add(rec.studentId)
      if (!eligibleStudents.has(rec.studentId)) {
        throw new AppError(400, 'One or more selected students do not belong to this class.')
      }
    }

    const insertStmt = db.prepare(`
      INSERT INTO student_attendance (
        id, class_id, department_id, user_id, attendance_date, status, marked_by, marked_by_role, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    const dupStmt = db.prepare('SELECT id FROM student_attendance WHERE user_id = ? AND attendance_date = ?')

    const tx = db.transaction(() => {
      checkDefaultMarks(db, records, 'studentId', date)
      for (const rec of records) {
        if (dupStmt.get(rec.studentId, date)) {
          const stu = eligibleStudents.get(rec.studentId)
          throw new AppError(409, `Attendance already submitted for ${stu.name} on ${date}.`)
        }
        insertStmt.run(
          uid('sa'),
          cls.id,
          cls.department_id,
          rec.studentId,
          date,
          rec.status,
          req.user.id,
          markedByRole,
          now,
          now,
        )
      }

      recordAudit(db, {
        actor: req.user,
        action: 'MARK_STUDENT_ATTENDANCE',
        entityType: 'student_attendance',
        entityId: cls.id,
        departmentId: cls.department_id,
        summary: `${req.user.name} (${markedByRole}) marked attendance for "${cls.name}" on ${date} (${records.length} students)`,
        ipAddress: req.ip,
      })
    })
    tx.immediate()

    res.status(201).json({ message: `Attendance saved for ${cls.name} on ${date}.`, count: records.length })
  }),
)

// ---------------- TEACHER ATTENDANCE ----------------
router.get(
  '/teachers',
  authorizeRoles('admin', 'hod', 'teacher'),
  asyncHandler(async (req, res) => {
    const db = getDb()
    const { departmentId, date, from, to } = req.query
    const conditions = []
    const params = []

    if (req.user.role === 'teacher') {
      conditions.push('ta.user_id = ?')
      params.push(req.user.id)
    } else if (req.user.role === 'hod') {
      if (!req.user.departmentId) return res.json([])
      conditions.push('ta.department_id = ?')
      params.push(req.user.departmentId)
    } else if (departmentId) {
      conditions.push('ta.department_id = ?')
      params.push(String(departmentId))
    }

    appendDateFilters(conditions, params, 'ta.attendance_date', { date, from, to })
    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''

    const rows = db
      .prepare(`
        SELECT ta.*,
               CASE WHEN lr.leave_type = 'On Duty (OD)' THEN 'On Duty' WHEN lr.id IS NOT NULL THEN 'Approved Leave' END AS indicator,
               u.name AS teacher_name,
               u.login_id AS employee_id,
               m.name AS marked_by_name
        FROM teacher_attendance ta
        ${approvedLeaveJoin('ta')}
        JOIN users u ON u.id = ta.user_id
        LEFT JOIN users m ON m.id = ta.marked_by
        ${whereClause}
        ORDER BY ta.attendance_date DESC, u.login_id ASC
      `)
      .all(...params)

    res.json(
      rows.map((r) => ({
        id: r.id,
        departmentId: r.department_id,
        userId: r.user_id,
        teacherName: r.teacher_name,
        employeeId: r.employee_id,
        attendanceDate: r.attendance_date,
        status: r.status,
        indicator: r.indicator,
        markedBy: r.marked_by,
        markedByName: r.marked_by_name || '',
        createdAt: r.created_at,
      })),
    )
  }),
)

router.post(
  '/teachers',
  authorizeRoles('hod'),
  validateBody(teacherAttendanceSchema),
  asyncHandler(async (req, res) => {
    const { date, records } = req.body
    assertNotFutureDate(date)
    if (!req.user.departmentId) {
      throw new AppError(403, 'You are not assigned to any department.')
    }

    const db = getDb()
    const deptTeachers = new Map(
      db
        .prepare("SELECT id, name FROM users WHERE role = 'teacher' AND active = 1 AND account_status != 'inactive' AND department_id = ?")
        .all(req.user.departmentId)
        .map((r) => [r.id, r]),
    )

    const seen = new Set()
    for (const rec of records) {
      if (seen.has(rec.teacherId)) {
        throw new AppError(400, 'Duplicate teacher entry in attendance payload.')
      }
      seen.add(rec.teacherId)
      if (!deptTeachers.has(rec.teacherId)) {
        throw new AppError(403, 'All teachers must be active members of your department.')
      }
    }

    const now = nowIso()
    const insertStmt = db.prepare(`
      INSERT INTO teacher_attendance (id, department_id, user_id, attendance_date, status, marked_by, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `)
    const dupStmt = db.prepare('SELECT id FROM teacher_attendance WHERE user_id = ? AND attendance_date = ?')

    const tx = db.transaction(() => {
      checkDefaultMarks(db, records, 'teacherId', date)
      for (const rec of records) {
        if (dupStmt.get(rec.teacherId, date)) {
          const t = deptTeachers.get(rec.teacherId)
          throw new AppError(409, `Attendance already submitted for ${t.name} on ${date}.`)
        }
        insertStmt.run(uid('ta'), req.user.departmentId, rec.teacherId, date, rec.status, req.user.id, now, now)
      }

      recordAudit(db, {
        actor: req.user,
        action: 'MARK_TEACHER_ATTENDANCE',
        entityType: 'teacher_attendance',
        entityId: req.user.departmentId,
        departmentId: req.user.departmentId,
        summary: `${req.user.name} marked teacher attendance on ${date} (${records.length} teachers)`,
        ipAddress: req.ip,
      })
    })
    tx.immediate()

    res.status(201).json({ message: `Teacher attendance saved for ${date}.`, count: records.length })
  }),
)

// ---------------- HOD ATTENDANCE ----------------
router.get(
  '/hods',
  authorizeRoles('admin', 'hod'),
  asyncHandler(async (req, res) => {
    const db = getDb()
    const { date, from, to } = req.query
    const conditions = []
    const params = []

    if (req.user.role === 'hod') {
      conditions.push('ha.user_id = ?')
      params.push(req.user.id)
    }

    appendDateFilters(conditions, params, 'ha.attendance_date', { date, from, to })
    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''

    const rows = db
      .prepare(`
        SELECT ha.*,
               CASE WHEN lr.leave_type = 'On Duty (OD)' THEN 'On Duty' WHEN lr.id IS NOT NULL THEN 'Approved Leave' END AS indicator,
               u.name AS hod_name,
               u.login_id AS employee_id,
               m.name AS marked_by_name
        FROM hod_attendance ha
        ${approvedLeaveJoin('ha')}
        JOIN users u ON u.id = ha.user_id
        LEFT JOIN users m ON m.id = ha.marked_by
        ${whereClause}
        ORDER BY ha.attendance_date DESC, u.login_id ASC
      `)
      .all(...params)

    res.json(
      rows.map((r) => ({
        id: r.id,
        departmentId: r.department_id || '',
        userId: r.user_id,
        hodName: r.hod_name,
        employeeId: r.employee_id,
        attendanceDate: r.attendance_date,
        status: r.status,
        indicator: r.indicator,
        markedBy: r.marked_by,
        markedByName: r.marked_by_name || '',
        createdAt: r.created_at,
      })),
    )
  }),
)

router.post(
  '/hods',
  authorizeRoles('admin'),
  validateBody(hodAttendanceSchema),
  asyncHandler(async (req, res) => {
    const { date, records } = req.body
    assertNotFutureDate(date)
    const db = getDb()

    const activeHods = new Map(
      db
        .prepare("SELECT id, name, department_id FROM users WHERE role = 'hod' AND active = 1 AND account_status != 'inactive'")
        .all()
        .map((r) => [r.id, r]),
    )

    const seen = new Set()
    for (const rec of records) {
      if (seen.has(rec.hodId)) {
        throw new AppError(400, 'Duplicate HOD entry in attendance payload.')
      }
      seen.add(rec.hodId)
      if (!activeHods.has(rec.hodId)) {
        throw new AppError(400, 'All selected HODs must be active HOD accounts.')
      }
    }

    const now = nowIso()
    const insertStmt = db.prepare(`
      INSERT INTO hod_attendance (id, department_id, user_id, attendance_date, status, marked_by, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `)
    const dupStmt = db.prepare('SELECT id FROM hod_attendance WHERE user_id = ? AND attendance_date = ?')

    const tx = db.transaction(() => {
      checkDefaultMarks(db, records, 'hodId', date)
      for (const rec of records) {
        if (dupStmt.get(rec.hodId, date)) {
          const h = activeHods.get(rec.hodId)
          throw new AppError(409, `Attendance already submitted for ${h.name} on ${date}.`)
        }
        const h = activeHods.get(rec.hodId)
        insertStmt.run(uid('ha'), h.department_id || null, rec.hodId, date, rec.status, req.user.id, now, now)
      }

      recordAudit(db, {
        actor: req.user,
        action: 'MARK_HOD_ATTENDANCE',
        entityType: 'hod_attendance',
        entityId: null,
        departmentId: null,
        summary: `${req.user.name} marked HOD attendance on ${date} (${records.length} HODs)`,
        ipAddress: req.ip,
      })
    })
    tx.immediate()

    res.status(201).json({ message: `HOD attendance saved for ${date}.`, count: records.length })
  }),
)

// ---------------- ATTENDANCE REPORTS ----------------
router.get(
  '/reports/summary',
  asyncHandler(async (req, res) => {
    const db = getDb()
    const { type = 'students', classId, departmentId, from, to } = req.query

    if (type === 'students') {
      const conditions = []
      const params = []
      if (req.user.role === 'student') {
        conditions.push('sa.user_id = ?')
        params.push(req.user.id)
      } else if (req.user.role === 'teacher') {
        if (classId) {
          const cls = db.prepare('SELECT id, department_id, advisor_id, co_advisor_id FROM classes WHERE id = ?').get(String(classId))
          if (!cls) throw new AppError(404, 'Class not found.')
          if (cls.department_id !== req.user.departmentId || (cls.advisor_id !== req.user.id && cls.co_advisor_id !== req.user.id)) {
            throw new AppError(403, 'You are not assigned to this class.')
          }
          conditions.push('sa.class_id = ?')
          params.push(cls.id)
        } else {
          conditions.push('sa.class_id IN (SELECT id FROM classes WHERE department_id = ? AND (advisor_id = ? OR co_advisor_id = ?))')
          params.push(req.user.departmentId, req.user.id, req.user.id)
        }
      } else if (req.user.role === 'hod') {
        if (!req.user.departmentId) return sendSummary(res, [])
        conditions.push('sa.department_id = ?')
        params.push(req.user.departmentId)
        if (classId) {
          conditions.push('sa.class_id = ?')
          params.push(String(classId))
        }
      } else {
        if (departmentId) {
          conditions.push('sa.department_id = ?')
          params.push(String(departmentId))
        }
        if (classId) {
          conditions.push('sa.class_id = ?')
          params.push(String(classId))
        }
      }

      appendDateFilters(conditions, params, 'sa.attendance_date', { from, to })
      const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''

      const items = db
        .prepare(`
          SELECT sa.user_id AS userId,
                 u.name,
                 s.register_no AS loginId,
                 sa.department_id AS departmentId,
                 sa.class_id AS classId,
                 c.name AS className,
                 COUNT(*) AS workingDays,
                 SUM(CASE WHEN sa.status = 'present' THEN 1 ELSE 0 END) AS presentDays,
                 SUM(CASE WHEN sa.status = 'absent' THEN 1 ELSE 0 END) AS absentDays,
                 COUNT(*) FILTER (WHERE lr.leave_type <> 'On Duty (OD)') AS approvedLeaveDays,
                 COUNT(*) FILTER (WHERE lr.leave_type = 'On Duty (OD)') AS onDutyDays
          FROM student_attendance sa
          ${approvedLeaveJoin('sa')}
          JOIN users u ON u.id = sa.user_id
          JOIN students s ON s.user_id = sa.user_id
          LEFT JOIN classes c ON c.id = sa.class_id
          ${whereClause}
          GROUP BY sa.user_id, sa.class_id
          ORDER BY s.register_no ASC
        `)
        .all(...params)
        .map((r) => ({ ...r, percentage: computePct(r.presentDays, r.workingDays) }))

      return sendSummary(res, items)
    }

    if (type === 'teachers') {
      if (req.user.role === 'student') throw new AppError(403, 'Access denied.')
      const conditions = []
      const params = []
      if (req.user.role === 'teacher') {
        conditions.push('ta.user_id = ?')
        params.push(req.user.id)
      } else if (req.user.role === 'hod') {
        if (!req.user.departmentId) return sendSummary(res, [])
        conditions.push('ta.department_id = ?')
        params.push(req.user.departmentId)
      } else if (departmentId) {
        conditions.push('ta.department_id = ?')
        params.push(String(departmentId))
      }

      appendDateFilters(conditions, params, 'ta.attendance_date', { from, to })
      const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''

      const items = db
        .prepare(`
          SELECT ta.user_id AS userId,
                 u.name,
                 u.login_id AS loginId,
                 ta.department_id AS departmentId,
                 COUNT(*) AS workingDays,
                 SUM(CASE WHEN ta.status = 'present' THEN 1 ELSE 0 END) AS presentDays,
                 SUM(CASE WHEN ta.status = 'absent' THEN 1 ELSE 0 END) AS absentDays,
                 COUNT(*) FILTER (WHERE lr.leave_type <> 'On Duty (OD)') AS approvedLeaveDays,
                 COUNT(*) FILTER (WHERE lr.leave_type = 'On Duty (OD)') AS onDutyDays
          FROM teacher_attendance ta
          ${approvedLeaveJoin('ta')}
          JOIN users u ON u.id = ta.user_id
          ${whereClause}
          GROUP BY ta.user_id
          ORDER BY u.login_id ASC
        `)
        .all(...params)
        .map((r) => ({ ...r, percentage: computePct(r.presentDays, r.workingDays) }))

      return sendSummary(res, items)
    }

    if (type === 'hods') {
      if (req.user.role !== 'admin' && req.user.role !== 'hod') throw new AppError(403, 'Access denied.')
      const conditions = []
      const params = []
      if (req.user.role === 'hod') {
        conditions.push('ha.user_id = ?')
        params.push(req.user.id)
      }

      appendDateFilters(conditions, params, 'ha.attendance_date', { from, to })
      const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''

      const items = db
        .prepare(`
          SELECT ha.user_id AS userId,
                 u.name,
                 u.login_id AS loginId,
                 ha.department_id AS departmentId,
                 COUNT(*) AS workingDays,
                 SUM(CASE WHEN ha.status = 'present' THEN 1 ELSE 0 END) AS presentDays,
                 SUM(CASE WHEN ha.status = 'absent' THEN 1 ELSE 0 END) AS absentDays,
                 COUNT(*) FILTER (WHERE lr.leave_type <> 'On Duty (OD)') AS approvedLeaveDays,
                 COUNT(*) FILTER (WHERE lr.leave_type = 'On Duty (OD)') AS onDutyDays
          FROM hod_attendance ha
          ${approvedLeaveJoin('ha')}
          JOIN users u ON u.id = ha.user_id
          ${whereClause}
          GROUP BY ha.user_id
          ORDER BY u.login_id ASC
        `)
        .all(...params)
        .map((r) => ({ ...r, percentage: computePct(r.presentDays, r.workingDays) }))

      return sendSummary(res, items)
    }

    throw new AppError(400, 'Invalid report type.')
  }),
)

module.exports = router
