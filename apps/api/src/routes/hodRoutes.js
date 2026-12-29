const express = require('express')
const { z } = require('zod')
const { getDb } = require('../db/connection')
const { authenticate, authorizeRoles } = require('../middleware/auth')
const { validateBody } = require('../middleware/validate')
const {
  accountIdSchema, hashInitialPassword, assertUniqueLoginId, assertUnchangedId, assertDepartmentExists, assignHodToDepartment,
} = require('../services/peopleService')
const { AppError, asyncHandler } = require('../utils/errors')
const { serializeHod } = require('../utils/serializers')
const { uid } = require('../utils/ids')
const { today, nowIso } = require('../utils/dates')
const { recordAudit } = require('../utils/audit')

const router = express.Router()

const hodBaseSchema = z.object({
  name: z.string().trim().min(1, 'Name is required.').max(120),
  employeeId: z.string().trim().optional(),
  departmentId: z.string().trim().optional(),
  designation: z.string().trim().min(1, 'Designation is required.').max(100),
  email: z.string().trim().email('Enter a valid email address.'),
  phone: z.string().trim().regex(/^[0-9]{10,15}$/, 'Enter a valid 10–15 digit phone number.'),
  active: z.boolean().optional(),
})

const createHodSchema = hodBaseSchema.extend({
  employeeId: accountIdSchema('HOD ID'),
})

router.use(authenticate)

router.get(
  '/',
  authorizeRoles('admin', 'hod'),
  asyncHandler(async (req, res) => {
    const db = getDb()
    if (req.user.role === 'hod') {
      const own = db.prepare("SELECT * FROM users WHERE role = 'hod' AND id = ?").get(req.user.id)
      return res.json(own ? [serializeHod(own)] : [])
    }
    if (req.query.unassigned === 'true' || req.query.eligibleFor !== undefined) {
      const deptId = req.query.eligibleFor ? String(req.query.eligibleFor).trim() : null
      const rows = deptId
        ? db
            .prepare(`
              SELECT * FROM users
              WHERE role = 'hod'
                AND active = 1
                AND account_status != 'inactive'
                AND (department_id IS NULL OR department_id = ?)
              ORDER BY name ASC
            `)
            .all(deptId)
        : db
            .prepare(`
              SELECT * FROM users
              WHERE role = 'hod'
                AND active = 1
                AND account_status != 'inactive'
                AND department_id IS NULL
              ORDER BY name ASC
            `)
            .all()
      return res.json(rows.map(serializeHod))
    }
    const search = String(req.query.search || '').trim()
    const rows = db.prepare(`SELECT * FROM users WHERE role = 'hod'
      AND (name LIKE @term OR login_id LIKE @term OR email LIKE @term OR phone LIKE @term)
      ORDER BY created_at DESC, name ASC`).all({ term: `%${search}%` })
    res.json(rows.map(serializeHod))
  }),
)

router.get(
  '/:id',
  authorizeRoles('admin', 'hod'),
  asyncHandler(async (req, res) => {
    if (req.user.role === 'hod' && req.params.id !== req.user.id) {
      throw new AppError(403, 'Access denied.')
    }
    const db = getDb()
    const row = db.prepare("SELECT * FROM users WHERE role = 'hod' AND id = ?").get(req.params.id)
    if (!row) throw new AppError(404, 'HOD not found.')
    res.json(serializeHod(row))
  }),
)

router.post(
  '/',
  authorizeRoles('admin'),
  validateBody(createHodSchema),
  asyncHandler(async (req, res) => {
    const data = req.body
    const db = getDb()

    const { employeeId } = data
    const passwordHash = await hashInitialPassword(employeeId)

    const id = uid('h')
    const createdDate = today()
    const now = nowIso()

    const tx = db.transaction(() => {
      assertUniqueLoginId(db, employeeId, 'employeeId')
      db.prepare(`
        INSERT INTO users (
          id, login_id, password_hash, role, name, email, phone, department_id, designation,
          active, account_status, account_activated_at, must_change_password, created_at, updated_at
        ) VALUES (?, ?, ?, 'hod', ?, ?, ?, NULL, ?, ?, 'active', ?, 1, ?, ?)
      `).run(id, employeeId, passwordHash, data.name, data.email, data.phone, data.designation, data.active === false ? 0 : 1, now, createdDate, now)

      recordAudit(db, {
        actor: req.user,
        action: 'CREATE',
        entityType: 'hod',
        entityId: id,
        departmentId: data.departmentId || null,
        summary: `${req.user.name} added "${data.name}"`,
        ipAddress: req.ip,
      })
    })
    tx.immediate()

    const created = db.prepare('SELECT * FROM users WHERE id = ?').get(id)
    res.status(201).json(serializeHod(created))
  }),
)

router.put(
  '/:id',
  authorizeRoles('admin'),
  validateBody(hodBaseSchema),
  asyncHandler(async (req, res) => {
    const data = req.body
    const db = getDb()

    const existing = db.prepare("SELECT * FROM users WHERE role = 'hod' AND id = ?").get(req.params.id)
    if (!existing) throw new AppError(404, 'HOD not found.')

    assertUnchangedId(data.employeeId, existing.login_id, 'employeeId')
    const now = nowIso()

    const tx = db.transaction(() => {
      db.prepare(`
        UPDATE users
        SET name = ?, email = ?, phone = ?, designation = ?, active = ?, updated_at = ?
        WHERE id = ?
      `).run(
        data.name,
        data.email,
        data.phone,
        data.designation,
        data.active === undefined ? existing.active : data.active ? 1 : 0,
        now,
        req.params.id,
      )

      if (data.departmentId !== undefined) {
        // Keep both sides of the relationship in sync when an HOD is
        // explicitly unassigned or moved to another department.
        if (data.departmentId) assertDepartmentExists(db, data.departmentId)
        assignHodToDepartment(db, req.params.id, data.departmentId || null)
      }

      recordAudit(db, {
        actor: req.user,
        action: 'UPDATE',
        entityType: 'hod',
        entityId: req.params.id,
        departmentId: data.departmentId === undefined ? existing.department_id : data.departmentId || null,
        summary: `${req.user.name} updated "${data.name}"`,
        ipAddress: req.ip,
      })
    })
    tx()

    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id)
    res.json(serializeHod(updated))
  }),
)

router.delete(
  '/:id',
  authorizeRoles('admin'),
  asyncHandler(async (req, res) => {
    const db = getDb()
    const existing = db.prepare("SELECT * FROM users WHERE role = 'hod' AND id = ?").get(req.params.id)
    if (!existing) throw new AppError(404, 'HOD not found.')

    const now = nowIso()
    const tx = db.transaction(() => {
      db.prepare('UPDATE departments SET hod_id = NULL, updated_at = ? WHERE hod_id = ?').run(now, req.params.id)
      db.prepare('DELETE FROM users WHERE id = ?').run(req.params.id)
      recordAudit(db, {
        actor: req.user,
        action: 'DELETE',
        entityType: 'hod',
        entityId: req.params.id,
        departmentId: existing.department_id,
        summary: `${req.user.name} deleted "${existing.name}"`,
        ipAddress: req.ip,
      })
    })
    tx()

    res.json({ message: 'HOD deleted.' })
  }),
)

module.exports = router
