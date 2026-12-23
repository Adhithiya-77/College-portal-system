const express = require('express')
const bcrypt = require('bcrypt')
const { z } = require('zod')
const env = require('../config/env')
const { getDb } = require('../db/connection')
const { authenticate, authorizeRoles, assertDepartmentAccess } = require('../middleware/auth')
const { validateBody } = require('../middleware/validate')
const { assertUniqueLoginId, assertDepartmentExists } = require('../services/peopleService')
const { AppError, asyncHandler } = require('../utils/errors')
const { serializeTeacher } = require('../utils/serializers')
const { uid } = require('../utils/ids')
const { nextSequentialLoginId, syncSequenceFloor } = require('../utils/idGenerator')
const { today, nowIso } = require('../utils/dates')
const { recordAudit } = require('../utils/audit')

const router = express.Router()

const teacherBaseSchema = z.object({
  name: z.string().trim().min(1, 'Name is required.').max(120),
  employeeId: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9-]{3,20}$/, 'Use 3–20 letters, numbers or hyphens for Employee ID.'),
  departmentId: z.string().trim().optional().default(''),
  designation: z.string().trim().min(1, 'Designation is required.').max(100),
  email: z.string().trim().email('Enter a valid email address.'),
  phone: z.string().trim().regex(/^[0-9]{10,15}$/, 'Enter a valid 10–15 digit phone number.'),
  active: z.boolean().optional(),
})

const createTeacherSchema = teacherBaseSchema.extend({
  employeeId: z
    .string()
    .trim()
    .refine((v) => !v || /^[A-Za-z0-9-]{3,20}$/.test(v), 'Use 3–20 letters, numbers or hyphens for Employee ID.')
    .optional()
    .default(''),
})

const SELECT_TEACHER = `
  SELECT u.*, t.employee_id
  FROM users u
  JOIN teachers t ON t.user_id = u.id
  WHERE u.role = 'teacher'
`

router.use(authenticate)

router.get(
  '/',
  authorizeRoles('admin', 'hod', 'teacher'),
  asyncHandler(async (req, res) => {
    const db = getDb()
    if (req.user.role === 'teacher') {
      const own = db.prepare(`${SELECT_TEACHER} AND u.id = ?`).get(req.user.id)
      return res.json(own ? [serializeTeacher(own)] : [])
    }

    const conditions = []
    const params = []
    if (req.user.role === 'hod') {
      if (!req.user.departmentId) return res.json(req.query.page ? { items: [], total: 0, page: 1, pageSize: 8 } : [])
      conditions.push('u.department_id = ?')
      params.push(req.user.departmentId)
    } else if (req.query.departmentId) {
      conditions.push('u.department_id = ?')
      params.push(String(req.query.departmentId))
    }

    if (req.query.search) {
      const term = `%${String(req.query.search).trim()}%`
      conditions.push('(u.name LIKE ? OR t.employee_id LIKE ? OR u.email LIKE ? OR u.phone LIKE ?)')
      params.push(term, term, term, term)
    }

    const whereClause = conditions.length ? ` AND ${conditions.join(' AND ')}` : ''
    const rows = db
      .prepare(`${SELECT_TEACHER}${whereClause} ORDER BY u.created_at DESC, u.name ASC`)
      .all(...params)
      .map(serializeTeacher)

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
  authorizeRoles('admin', 'hod', 'teacher'),
  asyncHandler(async (req, res) => {
    const db = getDb()
    const row = db.prepare(`${SELECT_TEACHER} AND u.id = ?`).get(req.params.id)
    if (!row) throw new AppError(404, 'Teacher not found.')

    if (req.user.role === 'teacher') {
      if (row.id !== req.user.id) throw new AppError(403, 'Access denied.')
    } else {
      assertDepartmentAccess(req.user, row.department_id)
    }

    res.json(serializeTeacher(row))
  }),
)

router.post(
  '/',
  authorizeRoles('admin', 'hod'),
  validateBody(createTeacherSchema),
  asyncHandler(async (req, res) => {
    const data = req.body
    const db = getDb()

    const departmentId = req.user.role === 'admin' ? data.departmentId : req.user.departmentId
    if (!departmentId) throw new AppError(400, 'Department is required.')
    if (req.user.role !== 'admin' && data.departmentId && data.departmentId !== req.user.departmentId) {
      throw new AppError(403, 'You can only add teachers to your own department.')
    }

    assertDepartmentExists(db, departmentId)

    // Determine employeeId before the transaction so we can hash it asynchronously
    const employeeId = data.employeeId ? data.employeeId.trim() : nextSequentialLoginId(db, 'teacher')
    assertUniqueLoginId(db, employeeId)
    const passwordHash = await bcrypt.hash(employeeId, env.bcryptRounds)

    const id = uid('t')
    const createdDate = today()
    const now = nowIso()

    const tx = db.transaction(() => {
      db.prepare(`
        INSERT INTO users (
          id, login_id, password_hash, role, name, email, phone, department_id, designation,
          active, account_status, account_activated_at, must_change_password, created_at, updated_at
        ) VALUES (?, ?, ?, 'teacher', ?, ?, ?, ?, ?, ?, 'active', ?, 1, ?, ?)
      `).run(
        id,
        employeeId,
        passwordHash,
        data.name,
        data.email,
        data.phone,
        departmentId,
        data.designation,
        data.active === false ? 0 : 1,
        now,
        createdDate,
        now,
      )

      db.prepare('INSERT INTO teachers (user_id, employee_id, designation) VALUES (?, ?, ?)').run(
        id,
        employeeId,
        data.designation,
      )
      syncSequenceFloor(db, 'teacher')

      recordAudit(db, {
        actor: req.user,
        action: 'CREATE',
        entityType: 'teacher',
        entityId: id,
        departmentId,
        summary: `${req.user.name} added "${data.name}"`,
        ipAddress: req.ip,
      })
    })
    tx()

    const created = db.prepare(`${SELECT_TEACHER} AND u.id = ?`).get(id)
    res.status(201).json(serializeTeacher(created))
  }),
)

router.put(
  '/:id',
  authorizeRoles('admin', 'hod'),
  validateBody(teacherBaseSchema),
  asyncHandler(async (req, res) => {
    const data = req.body
    const db = getDb()

    const existing = db.prepare(`${SELECT_TEACHER} AND u.id = ?`).get(req.params.id)
    if (!existing) throw new AppError(404, 'Teacher not found.')

    assertDepartmentAccess(req.user, existing.department_id)

    const departmentId = req.user.role === 'admin' ? data.departmentId : req.user.departmentId
    if (!departmentId) throw new AppError(400, 'Department is required.')
    if (req.user.role !== 'admin' && data.departmentId && data.departmentId !== req.user.departmentId) {
      throw new AppError(403, 'You cannot transfer a teacher to another department.')
    }

    assertDepartmentExists(db, departmentId)
    assertUniqueLoginId(db, data.employeeId, req.params.id)

    const now = nowIso()
    const tx = db.transaction(() => {
      db.prepare(`
        UPDATE users
        SET login_id = ?, name = ?, email = ?, phone = ?, department_id = ?, designation = ?, active = ?, updated_at = ?
        WHERE id = ?
      `).run(
        data.employeeId,
        data.name,
        data.email,
        data.phone,
        departmentId,
        data.designation,
        data.active === undefined ? existing.active : data.active ? 1 : 0,
        now,
        req.params.id,
      )

      db.prepare('UPDATE teachers SET employee_id = ?, designation = ? WHERE user_id = ?').run(
        data.employeeId,
        data.designation,
        req.params.id,
      )

      recordAudit(db, {
        actor: req.user,
        action: 'UPDATE',
        entityType: 'teacher',
        entityId: req.params.id,
        departmentId,
        summary: `${req.user.name} updated "${data.name}"`,
        ipAddress: req.ip,
      })
    })
    tx()

    const updated = db.prepare(`${SELECT_TEACHER} AND u.id = ?`).get(req.params.id)
    res.json(serializeTeacher(updated))
  }),
)

router.delete(
  '/:id',
  authorizeRoles('admin', 'hod'),
  asyncHandler(async (req, res) => {
    const db = getDb()
    const existing = db.prepare(`${SELECT_TEACHER} AND u.id = ?`).get(req.params.id)
    if (!existing) throw new AppError(404, 'Teacher not found.')

    assertDepartmentAccess(req.user, existing.department_id)

    const tx = db.transaction(() => {
      syncSequenceFloor(db, 'teacher')
      db.prepare('DELETE FROM users WHERE id = ?').run(req.params.id)
      recordAudit(db, {
        actor: req.user,
        action: 'DELETE',
        entityType: 'teacher',
        entityId: req.params.id,
        departmentId: existing.department_id,
        summary: `${req.user.name} deleted "${existing.name}"`,
        ipAddress: req.ip,
      })
    })
    tx()

    res.json({ message: 'Teacher deleted.' })
  }),
)

module.exports = router
