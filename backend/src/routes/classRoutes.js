const express = require('express')
const { z } = require('zod')
const { getDb } = require('../db/connection')
const { authenticate, authorizeRoles, assertDepartmentAccess } = require('../middleware/auth')
const { validateBody } = require('../middleware/validate')
const { assertDepartmentExists } = require('../services/peopleService')
const { AppError, asyncHandler } = require('../utils/errors')
const { serializeClass, serializeStudent } = require('../utils/serializers')
const { uid } = require('../utils/ids')
const { nowIso } = require('../utils/dates')
const { recordAudit } = require('../utils/audit')
const { syncAllocations } = require('../services/academicService')

const router = express.Router()

const classSchema = z.object({
  name: z.string().trim().min(1, 'Class name is required.').max(100),
  departmentId: z.string().trim().optional().default(''),
  year: z.enum(['1', '2', '3', '4'], { error: 'Year must be 1, 2, 3, or 4.' }),
  section: z.enum(['A', 'B', 'C'], { error: 'Section must be A, B, or C.' }),
  advisorId: z.string().trim().min(1, 'Class Advisor is required.'),
  coAdvisorId: z.string().trim().min(1, 'Co-Advisor is required.'),
})

const BASE_CLASS_SELECT = `
  SELECT c.*,
         adv.name AS advisor_name, adv.login_id AS advisor_employee_id,
         coadv.name AS co_advisor_name, coadv.login_id AS co_advisor_employee_id,
         (
           SELECT COUNT(*)
           FROM students s
           JOIN users su ON su.id = s.user_id
           WHERE su.role = 'student'
             AND NOT EXISTS (SELECT 1 FROM student_academic_records r WHERE r.student_id=s.user_id AND r.status='graduated')
             AND (s.class_id = c.id OR (s.class_id IS NULL AND su.department_id = c.department_id AND s.year = c.year AND s.section = c.section))
         ) AS student_count
  FROM classes c
  LEFT JOIN users adv ON adv.id = c.advisor_id
  LEFT JOIN users coadv ON coadv.id = c.co_advisor_id
`

function validateClassTeachers(db, { departmentId, advisorId, coAdvisorId, excludeClassId = null }) {
  if (advisorId === coAdvisorId) {
    throw new AppError(400, 'Class Advisor and Co-Advisor cannot be the same teacher.')
  }

  for (const [label, teacherId] of [
    ['Class Advisor', advisorId],
    ['Co-Advisor', coAdvisorId],
  ]) {
    const teacher = db
      .prepare('SELECT id, name, role, department_id, active, account_status FROM users WHERE id = ?')
      .get(teacherId)

    if (!teacher || teacher.role !== 'teacher') {
      throw new AppError(400, `${label} must be an existing teacher account.`)
    }
    if (!teacher.active || teacher.account_status === 'inactive') {
      throw new AppError(400, `${label} (${teacher.name}) is inactive and cannot be assigned.`)
    }
    // Department check must run before conflict check so cross-dept assignments return 400 not 409
    if (teacher.department_id !== departmentId) {
      throw new AppError(400, `${label} (${teacher.name}) must belong to the same department as the class.`)
    }

    const conflict = excludeClassId
      ? db
          .prepare("SELECT id, name FROM classes WHERE status = 'active' AND id != ? AND (advisor_id = ? OR co_advisor_id = ?)")
          .get(excludeClassId, teacherId, teacherId)
      : db
          .prepare("SELECT id, name FROM classes WHERE status = 'active' AND (advisor_id = ? OR co_advisor_id = ?)")
          .get(teacherId, teacherId)

    if (conflict) {
      throw new AppError(409, `${teacher.name} is already assigned to active class "${conflict.name}".`)
    }
  }
}

function linkMatchingStudentsToClass(db, classId, departmentId, year, section) {
  db.prepare(`
    UPDATE students
    SET class_id = ?
    WHERE year = ? AND section = ?
      AND NOT EXISTS (SELECT 1 FROM student_academic_records r WHERE r.student_id=students.user_id AND r.status='graduated')
      AND user_id IN (SELECT id FROM users WHERE role = 'student' AND department_id = ?)
  `).run(classId, year, section, departmentId)
  syncAllocations(db)
}

router.use(authenticate)

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const db = getDb()
    const includeArchived = req.query.includeArchived === 'true'
    const statusClause = includeArchived ? '' : " AND c.status = 'active'"

    let rows = []
    if (req.user.role === 'admin') {
      rows = db.prepare(`${BASE_CLASS_SELECT} WHERE 1=1${statusClause} ORDER BY c.year ASC, c.section ASC, c.name ASC`).all()
    } else if (req.user.role === 'hod') {
      if (!req.user.departmentId) return res.json([])
      rows = db
        .prepare(`${BASE_CLASS_SELECT} WHERE c.department_id = ?${statusClause} ORDER BY c.year ASC, c.section ASC, c.name ASC`)
        .all(req.user.departmentId)
    } else if (req.user.role === 'teacher') {
      rows = db
        .prepare(`${BASE_CLASS_SELECT} WHERE c.status = 'active' AND (c.advisor_id = ? OR c.co_advisor_id = ?) ORDER BY c.year ASC, c.section ASC`)
        .all(req.user.id, req.user.id)
    } else {
      const stu = db.prepare('SELECT class_id, year, section FROM students WHERE user_id = ?').get(req.user.id)
      if (!stu) return res.json([])
      rows = stu.class_id
        ? db.prepare(`${BASE_CLASS_SELECT} WHERE c.id = ?`).all(stu.class_id)
        : db
            .prepare(`${BASE_CLASS_SELECT} WHERE c.status = 'active' AND c.department_id = ? AND c.year = ? AND c.section = ?`)
            .all(req.user.departmentId || '', stu.year, stu.section)
    }

    res.json(rows.map(serializeClass))
  }),
)

router.get(
  '/:id/students',
  authorizeRoles('admin', 'hod', 'teacher'),
  asyncHandler(async (req, res) => {
    const db = getDb()
    const cls = db.prepare('SELECT * FROM classes WHERE id = ?').get(req.params.id)
    if (!cls) throw new AppError(404, 'Class not found.')

    if (req.user.role === 'hod') {
      assertDepartmentAccess(req.user, cls.department_id)
    } else if (req.user.role === 'teacher') {
      if (cls.department_id !== req.user.departmentId || (cls.advisor_id !== req.user.id && cls.co_advisor_id !== req.user.id)) {
        throw new AppError(403, 'You are not assigned as Advisor or Co-Advisor for this class.')
      }
    }

    const rows = db
      .prepare(`
        SELECT u.*, s.register_no, s.year, s.section, s.class_id
        FROM users u
        JOIN students s ON s.user_id = u.id
        WHERE u.role = 'student'
          AND u.active = 1
          AND NOT EXISTS (SELECT 1 FROM student_academic_records r WHERE r.student_id=s.user_id AND r.status='graduated')
          AND (s.class_id = ? OR (s.class_id IS NULL AND u.department_id = ? AND s.year = ? AND s.section = ?))
        ORDER BY s.register_no ASC, u.name ASC
      `)
      .all(cls.id, cls.department_id, cls.year, cls.section)

    res.json(rows.map(serializeStudent))
  }),
)

router.post(
  '/',
  authorizeRoles('admin', 'hod'),
  validateBody(classSchema),
  asyncHandler(async (req, res) => {
    const data = req.body
    const db = getDb()

    const departmentId = req.user.role === 'admin' ? data.departmentId : req.user.departmentId
    if (!departmentId) throw new AppError(400, 'Department is required.')
    if (req.user.role !== 'admin' && data.departmentId && data.departmentId !== req.user.departmentId) {
      throw new AppError(403, 'You can only create classes in your own department.')
    }

    assertDepartmentExists(db, departmentId)

    // Validate teachers first so invalid-teacher errors (400) take precedence over duplicate-class (409)
    validateClassTeachers(db, {
      departmentId,
      advisorId: data.advisorId,
      coAdvisorId: data.coAdvisorId,
    })

    const duplicate = db
      .prepare("SELECT id, name FROM classes WHERE status = 'active' AND department_id = ? AND year = ? AND section = ?")
      .get(departmentId, data.year, data.section)
    if (duplicate) {
      throw new AppError(409, `An active class for Year ${data.year} Section ${data.section} already exists ("${duplicate.name}").`)
    }

    const id = uid('cls')
    const now = nowIso()

    const tx = db.transaction(() => {
      db.prepare(`
        INSERT INTO classes (id, name, department_id, year, section, advisor_id, co_advisor_id, status, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)
      `).run(id, data.name, departmentId, data.year, data.section, data.advisorId, data.coAdvisorId, now, now)

      linkMatchingStudentsToClass(db, id, departmentId, data.year, data.section)

      recordAudit(db, {
        actor: req.user,
        action: 'CREATE',
        entityType: 'class',
        entityId: id,
        departmentId,
        summary: `${req.user.name} created class "${data.name}"`,
        ipAddress: req.ip,
      })
    })
    tx()

    const created = db.prepare(`${BASE_CLASS_SELECT} WHERE c.id = ?`).get(id)
    res.status(201).json(serializeClass(created))
  }),
)

router.put(
  '/:id',
  authorizeRoles('admin', 'hod'),
  validateBody(classSchema),
  asyncHandler(async (req, res) => {
    const data = req.body
    const db = getDb()

    const existing = db.prepare('SELECT * FROM classes WHERE id = ?').get(req.params.id)
    if (!existing) throw new AppError(404, 'Class not found.')
    if (existing.status === 'archived') {
      throw new AppError(400, 'Archived classes cannot be modified.')
    }

    assertDepartmentAccess(req.user, existing.department_id)

    const departmentId = req.user.role === 'admin' ? data.departmentId || existing.department_id : existing.department_id
    assertDepartmentExists(db, departmentId)

    const duplicate = db
      .prepare("SELECT id, name FROM classes WHERE status = 'active' AND id != ? AND department_id = ? AND year = ? AND section = ?")
      .get(req.params.id, departmentId, data.year, data.section)
    if (duplicate) {
      throw new AppError(409, `Another active class for Year ${data.year} Section ${data.section} already exists ("${duplicate.name}").`)
    }

    validateClassTeachers(db, {
      departmentId,
      advisorId: data.advisorId,
      coAdvisorId: data.coAdvisorId,
      excludeClassId: req.params.id,
    })

    const now = nowIso()
    const tx = db.transaction(() => {
      db.prepare(`
        UPDATE classes
        SET name = ?, department_id = ?, year = ?, section = ?, advisor_id = ?, co_advisor_id = ?, updated_at = ?
        WHERE id = ?
      `).run(data.name, departmentId, data.year, data.section, data.advisorId, data.coAdvisorId, now, req.params.id)

      db.prepare('UPDATE students SET class_id = NULL WHERE class_id = ?').run(req.params.id)
      linkMatchingStudentsToClass(db, req.params.id, departmentId, data.year, data.section)

      recordAudit(db, {
        actor: req.user,
        action: 'UPDATE',
        entityType: 'class',
        entityId: req.params.id,
        departmentId,
        summary: `${req.user.name} updated class "${data.name}"`,
        ipAddress: req.ip,
      })
    })
    tx()

    const updated = db.prepare(`${BASE_CLASS_SELECT} WHERE c.id = ?`).get(req.params.id)
    res.json(serializeClass(updated))
  }),
)

router.delete(
  '/:id',
  authorizeRoles('admin', 'hod'),
  asyncHandler(async (req, res) => {
    const db = getDb()
    const existing = db.prepare('SELECT * FROM classes WHERE id = ?').get(req.params.id)
    if (!existing) throw new AppError(404, 'Class not found.')

    assertDepartmentAccess(req.user, existing.department_id)

    const hasHistory = Boolean(db.prepare(`SELECT 1 FROM student_attendance WHERE class_id = ?
      UNION ALL SELECT 1 FROM student_academic_records WHERE class_id = ?
      UNION ALL SELECT 1 FROM leave_requests WHERE class_id = ? OR closed_class_id = ? LIMIT 1`)
      .get(req.params.id, req.params.id, req.params.id, req.params.id))
    const now = nowIso()

    const tx = db.transaction(() => {
      db.prepare('UPDATE students SET class_id = NULL WHERE class_id = ?').run(req.params.id)

      if (hasHistory) {
        db.prepare("UPDATE classes SET status = 'archived', advisor_id = NULL, co_advisor_id = NULL, updated_at = ? WHERE id = ?").run(now, req.params.id)
        syncAllocations(db)
        recordAudit(db, {
          actor: req.user,
          action: 'ARCHIVE',
          entityType: 'class',
          entityId: req.params.id,
          departmentId: existing.department_id,
          summary: `${req.user.name} archived class "${existing.name}" (history preserved)`,
          ipAddress: req.ip,
        })
      } else {
        db.prepare('DELETE FROM classes WHERE id = ?').run(req.params.id)
        recordAudit(db, {
          actor: req.user,
          action: 'DELETE',
          entityType: 'class',
          entityId: req.params.id,
          departmentId: existing.department_id,
          summary: `${req.user.name} deleted class "${existing.name}"`,
          ipAddress: req.ip,
        })
      }
    })
    tx()

    res.json({
      archived: hasHistory,
      message: hasHistory
        ? 'Class archived to preserve historical records.'
        : 'Class deleted.',
    })
  }),
)

module.exports = router
