const express = require('express')
const { z } = require('zod')
const { getDb } = require('../db/connection')
const { authenticate, authorizeRoles, assertDepartmentAccess } = require('../middleware/auth')
const { validateBody } = require('../middleware/validate')
const { SELECT_STUDENT, accountIdSchema, assertUniqueLoginId, assertUnchangedId, assertDepartmentExists } = require('../services/peopleService')
const { issueAccountToken } = require('../services/tokenService')
const { AppError, asyncHandler } = require('../utils/errors')
const { serializeStudent } = require('../utils/serializers')
const { uid } = require('../utils/ids')
const { today, nowIso } = require('../utils/dates')
const { recordAudit } = require('../utils/audit')
const { syncAllocations } = require('../services/academicService')

const router = express.Router()

const studentSchema = z.object({
  name: z.string().trim().min(1, 'Name is required.').max(120),
  registerNo: z.string().trim().optional(),
  departmentId: z.string().trim().optional().default(''),
  year: z.enum(['1', '2', '3', '4'], { errorMap: () => ({ message: 'Year must be 1, 2, 3, or 4.' }) }),
  section: z.enum(['A', 'B', 'C'], { errorMap: () => ({ message: 'Section must be A, B, or C.' }) }),
  email: z.string().trim().email('Enter a valid email address.'),
  phone: z.string().trim().regex(/^[0-9]{10,15}$/, 'Enter a valid 10–15 digit phone number.'),
  active: z.boolean().optional(),
})

router.use(authenticate)

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const db = getDb()
    if (req.user.role === 'student') {
      const own = db.prepare(`${SELECT_STUDENT} AND u.id = ?`).get(req.user.id)
      return res.json(own ? [serializeStudent(own)] : [])
    }

    const conditions = []
    const params = []

    if (req.user.role !== 'admin') {
      if (!req.user.departmentId) return res.json(req.query.page ? { items: [], total: 0, page: 1, pageSize: 8 } : [])
      conditions.push('u.department_id = ?')
      params.push(req.user.departmentId)
    } else if (req.query.departmentId) {
      conditions.push('u.department_id = ?')
      params.push(String(req.query.departmentId))
    }

    if (req.query.year) {
      conditions.push('s.year = ?')
      params.push(String(req.query.year))
    }
    if (req.query.section) {
      conditions.push('s.section = ?')
      params.push(String(req.query.section))
    }
    if (req.query.search) {
      const term = `%${String(req.query.search).trim()}%`
      conditions.push('(u.name LIKE ? OR s.register_no LIKE ? OR u.email LIKE ? OR u.phone LIKE ?)')
      params.push(term, term, term, term)
    }

    const whereClause = conditions.length ? ` AND ${conditions.join(' AND ')}` : ''
    const rows = db
      .prepare(`${SELECT_STUDENT}${whereClause} ORDER BY u.created_at DESC, u.name ASC`)
      .all(...params)
      .map(serializeStudent)

    if (req.query.page) {
      const pageSize = Math.min(Math.max(Number(req.query.limit) || 8, 1), 100)
      const page = Math.max(Number(req.query.page) || 1, 1)
      const start = (page - 1) * pageSize
      return res.json({
        items: rows.slice(start, start + pageSize),
        total: rows.length,
        page,
        pageSize,
        totalPages: Math.max(1, Math.ceil(rows.length / pageSize)),
      })
    }

    res.json(rows)
  }),
)

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const db = getDb()
    const row = db.prepare(`${SELECT_STUDENT} AND u.id = ?`).get(req.params.id)
    if (!row) throw new AppError(404, 'Student not found.')

    if (req.user.role === 'student') {
      if (row.id !== req.user.id) throw new AppError(403, 'Access denied.')
    } else {
      assertDepartmentAccess(req.user, row.department_id)
    }

    res.json(serializeStudent(row))
  }),
)

router.post(
  '/',
  authorizeRoles('admin', 'hod', 'teacher'),
  validateBody(studentSchema.extend({ registerNo: accountIdSchema('Student Register Number') })),
  asyncHandler(async (req, res) => {
    const data = req.body
    const db = getDb()

    const departmentId = req.user.role === 'admin' ? data.departmentId : req.user.departmentId
    if (!departmentId) {
      throw new AppError(400, 'Department is required.')
    }
    if (req.user.role !== 'admin' && data.departmentId && data.departmentId !== req.user.departmentId) {
      throw new AppError(403, 'You can only add students to your own department.')
    }

    assertDepartmentExists(db, departmentId)

    const id = uid('s')
    const createdDate = today()
    const now = nowIso()
    let issuedToken

    const tx = db.transaction(() => {
      const { registerNo } = data
      assertUniqueLoginId(db, registerNo, 'registerNo')
      db.prepare(`
        INSERT INTO users (
          id, login_id, password_hash, role, name, email, phone, department_id, designation,
          active, account_status, account_activated_at, must_change_password, created_at, updated_at
        ) VALUES (?, ?, '!PENDING_ACTIVATION!', 'student', ?, ?, ?, ?, NULL, ?, 'pending', NULL, 0, ?, ?)
      `).run(id, registerNo, data.name, data.email, data.phone, departmentId, data.active === false ? 0 : 1, createdDate, now)

      const matchedClass = db
        .prepare("SELECT id FROM classes WHERE status = 'active' AND department_id = ? AND year = ? AND section = ? LIMIT 1")
        .get(departmentId, data.year, data.section)

      db.prepare('INSERT INTO students (user_id, register_no, year, section, class_id) VALUES (?, ?, ?, ?, ?)').run(
        id,
        registerNo,
        data.year,
        data.section,
        matchedClass?.id || null,
      )
      syncAllocations(db, id)

      issuedToken = issueAccountToken(db, {
        userId: id,
        purpose: 'activation',
        createdBy: req.user.id,
      })

      recordAudit(db, {
        actor: req.user,
        action: 'CREATE',
        entityType: 'student',
        entityId: id,
        departmentId,
        summary: `${req.user.name} added "${data.name}" (pending activation)`,
        ipAddress: req.ip,
      })
    })
    tx.immediate()

    const created = db.prepare(`${SELECT_STUDENT} AND u.id = ?`).get(id)
    res.status(201).json({
      ...serializeStudent(created),
      activationToken: issuedToken.rawToken,
      activationExpiresAt: issuedToken.expiresAt,
    })
  }),
)

router.post(
  '/:id/activation-token',
  authorizeRoles('admin', 'hod', 'teacher'),
  asyncHandler(async (req, res) => {
    const db = getDb()
    const existing = db.prepare(`${SELECT_STUDENT} AND u.id = ?`).get(req.params.id)
    if (!existing) throw new AppError(404, 'Student not found.')

    assertDepartmentAccess(req.user, existing.department_id)
    if (existing.account_status !== 'pending') {
      throw new AppError(400, 'This student account is already activated.')
    }

    let issuedToken
    const tx = db.transaction(() => {
      issuedToken = issueAccountToken(db, {
        userId: existing.id,
        purpose: 'activation',
        createdBy: req.user.id,
      })

      recordAudit(db, {
        actor: req.user,
        action: 'ISSUE_ACTIVATION_TOKEN',
        entityType: 'student',
        entityId: existing.id,
        departmentId: existing.department_id,
        summary: `${req.user.name} reissued activation token for "${existing.name}"`,
        ipAddress: req.ip,
      })
    })
    tx()

    res.json({
      registerNo: existing.register_no,
      activationToken: issuedToken.rawToken,
      activationExpiresAt: issuedToken.expiresAt,
    })
  }),
)

router.put(
  '/:id',
  authorizeRoles('admin', 'hod', 'teacher'),
  validateBody(studentSchema),
  asyncHandler(async (req, res) => {
    const data = req.body
    const db = getDb()

    const existing = db.prepare(`${SELECT_STUDENT} AND u.id = ?`).get(req.params.id)
    if (!existing) throw new AppError(404, 'Student not found.')

    assertDepartmentAccess(req.user, existing.department_id)

    const departmentId = req.user.role === 'admin' ? data.departmentId : req.user.departmentId
    if (!departmentId) throw new AppError(400, 'Department is required.')
    if (req.user.role !== 'admin' && data.departmentId && data.departmentId !== req.user.departmentId) {
      throw new AppError(403, 'You cannot transfer a student to another department.')
    }

    assertDepartmentExists(db, departmentId)
    assertUnchangedId(data.registerNo, existing.register_no, 'registerNo')
    if (existing.academic_status && existing.year !== data.year) {
      throw new AppError(409, 'Use Academic Progression to change the year of an allocated student.')
    }
    if (existing.academic_status === 'graduated' && (departmentId !== existing.department_id || data.section !== existing.section)) {
      throw new AppError(409, 'Graduated students retain their final allocation.')
    }

    const now = nowIso()
    const tx = db.transaction(() => {
      db.prepare(`
        UPDATE users
        SET name = ?, email = ?, phone = ?, department_id = ?, active = ?, updated_at = ?
        WHERE id = ?
      `).run(
        data.name,
        data.email,
        data.phone,
        departmentId,
        data.active === undefined ? existing.active : data.active ? 1 : 0,
        now,
        req.params.id,
      )

      const matchedClass = db
        .prepare("SELECT id FROM classes WHERE status = 'active' AND department_id = ? AND year = ? AND section = ? LIMIT 1")
        .get(departmentId, data.year, data.section)

      db.prepare('UPDATE students SET year = ?, section = ?, class_id = ? WHERE user_id = ?').run(
        data.year,
        data.section,
        matchedClass?.id || null,
        req.params.id,
      )

      syncAllocations(db, existing.id)
      recordAudit(db, {
        actor: req.user,
        action: 'UPDATE',
        entityType: 'student',
        entityId: req.params.id,
        departmentId,
        summary: `${req.user.name} updated "${data.name}"`,
        ipAddress: req.ip,
      })
    })
    tx()

    const updated = db.prepare(`${SELECT_STUDENT} AND u.id = ?`).get(req.params.id)
    res.json(serializeStudent(updated))
  }),
)

router.delete(
  '/:id',
  authorizeRoles('admin', 'hod', 'teacher'),
  asyncHandler(async (req, res) => {
    const db = getDb()
    const existing = db.prepare(`${SELECT_STUDENT} AND u.id = ?`).get(req.params.id)
    if (!existing) throw new AppError(404, 'Student not found.')

    assertDepartmentAccess(req.user, existing.department_id)

    if (db.prepare('SELECT 1 FROM student_academic_records WHERE student_id=?').get(existing.id)) {
      throw new AppError(409, 'Academic records must be retained. Deactivate this student instead.')
    }
    const tx = db.transaction(() => {
      db.prepare('DELETE FROM users WHERE id = ?').run(req.params.id)
      recordAudit(db, {
        actor: req.user,
        action: 'DELETE',
        entityType: 'student',
        entityId: req.params.id,
        departmentId: existing.department_id,
        summary: `${req.user.name} deleted "${existing.name}"`,
        ipAddress: req.ip,
      })
    })
    tx()

    res.json({ message: 'Student deleted.' })
  }),
)

module.exports = router
