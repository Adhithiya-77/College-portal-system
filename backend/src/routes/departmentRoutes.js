const express = require('express')
const { z } = require('zod')
const { getDb } = require('../db/connection')
const { authenticate, authorizeRoles } = require('../middleware/auth')
const { validateBody } = require('../middleware/validate')
const { assertDepartmentExists, assignHodToDepartment } = require('../services/peopleService')
const { AppError, asyncHandler } = require('../utils/errors')
const { serializeDepartment } = require('../utils/serializers')
const { uid } = require('../utils/ids')
const { nowIso } = require('../utils/dates')
const { recordAudit } = require('../utils/audit')

const router = express.Router()

const departmentSchema = z.object({
  code: z.string().trim().min(1, 'Department code is required.').max(30),
  name: z.string().trim().min(1, 'Department name is required.').max(120),
  description: z.string().trim().max(500).optional().default(''),
  status: z.enum(['active', 'inactive']).optional().default('active'),
  hodId: z.string().trim().optional().default(''),
})

router.use(authenticate)

router.get(
  '/',
  asyncHandler(async (_req, res) => {
    const db = getDb()
    const rows = db.prepare('SELECT * FROM departments ORDER BY code ASC').all()
    res.json(rows.map(serializeDepartment))
  }),
)

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const db = getDb()
    const row = db.prepare('SELECT * FROM departments WHERE id = ?').get(req.params.id)
    if (!row) throw new AppError(404, 'Department not found.')
    res.json(serializeDepartment(row))
  }),
)

router.post(
  '/',
  authorizeRoles('admin'),
  validateBody(departmentSchema),
  asyncHandler(async (req, res) => {
    const { code, name, description, status, hodId } = req.body
    const db = getDb()

    const clash = db.prepare('SELECT id FROM departments WHERE code = ?').get(code)
    if (clash) throw new AppError(409, `Department code "${code}" already exists.`)

    if (hodId) {
      const hod = db.prepare("SELECT id FROM users WHERE id = ? AND role = 'hod'").get(hodId)
      if (!hod) throw new AppError(400, 'Selected HOD account was not found.')
    }

    const id = uid('d')
    const now = nowIso()

    const tx = db.transaction(() => {
      db.prepare('INSERT INTO departments (id, code, name, description, hod_id, status, created_at, updated_at) VALUES (?, ?, ?, ?, NULL, ?, ?, ?)').run(
        id,
        code,
        name,
        description,
        status,
        now,
        now,
      )
      if (hodId) {
        assignHodToDepartment(db, hodId, id)
      }
      recordAudit(db, {
        actor: req.user,
        action: 'CREATE',
        entityType: 'department',
        entityId: id,
        departmentId: id,
        summary: `${req.user.name} saved department "${code}"`,
        ipAddress: req.ip,
      })
    })
    tx()

    const created = db.prepare('SELECT * FROM departments WHERE id = ?').get(id)
    res.status(201).json(serializeDepartment(created))
  }),
)

router.put(
  '/:id',
  authorizeRoles('admin'),
  validateBody(departmentSchema),
  asyncHandler(async (req, res) => {
    const { code, name, description, status, hodId } = req.body
    const db = getDb()

    const existing = assertDepartmentExists(db, req.params.id)
    if (!existing) throw new AppError(404, 'Department not found.')

    const clash = db.prepare('SELECT id FROM departments WHERE code = ? AND id != ?').get(code, req.params.id)
    if (clash) throw new AppError(409, `Department code "${code}" already exists.`)

    if (hodId) {
      const hod = db.prepare("SELECT id FROM users WHERE id = ? AND role = 'hod'").get(hodId)
      if (!hod) throw new AppError(400, 'Selected HOD account was not found.')
    }

    const now = nowIso()
    const tx = db.transaction(() => {
      db.prepare('UPDATE departments SET code = ?, name = ?, description = ?, status = ?, updated_at = ? WHERE id = ?').run(
        code,
        name,
        description,
        status,
        now,
        req.params.id,
      )

      if (existing.hod_id && existing.hod_id !== hodId) {
        db.prepare('UPDATE users SET department_id = NULL, updated_at = ? WHERE id = ?').run(now, existing.hod_id)
        db.prepare('UPDATE departments SET hod_id = NULL, updated_at = ? WHERE id = ?').run(now, req.params.id)
      }
      if (hodId) {
        assignHodToDepartment(db, hodId, req.params.id)
      }

      recordAudit(db, {
        actor: req.user,
        action: 'UPDATE',
        entityType: 'department',
        entityId: req.params.id,
        departmentId: req.params.id,
        summary: `${req.user.name} saved department "${code}"`,
        ipAddress: req.ip,
      })
    })
    tx()

    const updated = db.prepare('SELECT * FROM departments WHERE id = ?').get(req.params.id)
    res.json(serializeDepartment(updated))
  }),
)

router.delete(
  '/:id',
  authorizeRoles('admin'),
  asyncHandler(async (req, res) => {
    const db = getDb()
    const existing = db.prepare('SELECT * FROM departments WHERE id = ?').get(req.params.id)
    if (!existing) throw new AppError(404, 'Department not found.')

    const linked = []
    if (db.prepare("SELECT 1 FROM users WHERE department_id = ? AND role = 'student'").get(req.params.id)) linked.push('students')
    if (db.prepare("SELECT 1 FROM users WHERE department_id = ? AND role = 'teacher'").get(req.params.id)) linked.push('teachers')
    if (db.prepare('SELECT 1 FROM clubs WHERE department_id = ?').get(req.params.id)) linked.push('clubs')
    if (db.prepare('SELECT 1 FROM events WHERE department_id = ?').get(req.params.id)) linked.push('events')
    if (db.prepare('SELECT 1 FROM announcements WHERE department_id = ? OR target_department_id = ?').get(req.params.id, req.params.id)) {
      linked.push('announcements')
    }

    if (linked.length) {
      throw new AppError(400, `Cannot delete: this department still has ${linked.join(', ')}.`)
    }

    const now = nowIso()
    const tx = db.transaction(() => {
      db.prepare("UPDATE users SET department_id = NULL, updated_at = ? WHERE department_id = ? AND role = 'hod'").run(now, req.params.id)
      db.prepare('DELETE FROM departments WHERE id = ?').run(req.params.id)
      recordAudit(db, {
        actor: req.user,
        action: 'DELETE',
        entityType: 'department',
        entityId: req.params.id,
        departmentId: null,
        summary: `${req.user.name} deleted "${existing.name}"`,
        ipAddress: req.ip,
      })
    })
    tx()

    res.json({ message: 'Department deleted.' })
  }),
)

module.exports = router
