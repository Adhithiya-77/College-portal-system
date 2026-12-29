const express = require('express')
const { z } = require('zod')
const { getDb } = require('../db/connection')
const { authenticate, authorizeRoles } = require('../middleware/auth')
const { validateBody } = require('../middleware/validate')
const { AppError, asyncHandler } = require('../utils/errors')
const { serializeUserAuth, serializeAdmin } = require('../utils/serializers')
const { uid } = require('../utils/ids')
const { today, nowIso } = require('../utils/dates')
const { recordAudit } = require('../utils/audit')

const usersRouter = express.Router()
const adminsRouter = express.Router()

const activeSchema = z.object({
  active: z.boolean(),
})

const adminProfileSchema = z.object({
  name: z.string().trim().min(1, 'Name is required.').max(120),
  designation: z.string().trim().min(1, 'Designation is required.').max(100),
  email: z.string().trim().email('Enter a valid email address.'),
  phone: z.string().trim().regex(/^[0-9]{10,15}$/, 'Enter a valid 10–15 digit phone number.'),
})

usersRouter.use(authenticate, authorizeRoles('admin'))

usersRouter.get(
  '/',
  asyncHandler(async (_req, res) => {
    const db = getDb()
    const rows = db.prepare('SELECT * FROM users ORDER BY role ASC, name ASC').all()
    const studentsById = new Map(
      db.prepare('SELECT * FROM students').all().map((s) => [s.user_id, s]),
    )
    res.json(rows.map((u) => serializeUserAuth(u, studentsById.get(u.id))))
  }),
)

usersRouter.patch(
  '/:id',
  validateBody(activeSchema),
  asyncHandler(async (req, res) => {
    if (req.params.id === req.user.id) {
      throw new AppError(400, 'You cannot deactivate yourself.')
    }

    const db = getDb()
    const target = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id)
    if (!target) throw new AppError(404, 'User not found.')

    const activeInt = req.body.active ? 1 : 0
    const nextStatus = req.body.active
      ? String(target.password_hash || '').startsWith('!')
        ? 'pending'
        : 'active'
      : 'inactive'
    const now = nowIso()
    const tx = db.transaction(() => {
      db.prepare('UPDATE users SET active = ?, account_status = ?, updated_at = ? WHERE id = ?').run(
        activeInt,
        nextStatus,
        now,
        req.params.id,
      )
      db.prepare(`
        INSERT INTO notifications (
          id, title, message, notification_type, related_entity_type, related_entity_id,
          target_type, target_department_id, target_year, target_section, target_role, target_user_id,
          announcement_id, date, created_at
        ) VALUES (?, ?, ?, 'account', 'user', ?, 'user', NULL, NULL, NULL, NULL, ?, NULL, ?, ?)
      `).run(
        uid('n'),
        req.body.active ? 'Account activated' : 'Account deactivated',
        `Your account status was updated to ${req.body.active ? 'active' : 'inactive'} by the administrator.`,
        req.params.id,
        req.params.id,
        today(),
        now,
      )
      recordAudit(db, {
        actor: req.user,
        action: req.body.active ? 'ACTIVATE_USER' : 'DEACTIVATE_USER',
        entityType: 'user',
        entityId: req.params.id,
        departmentId: target.department_id,
        summary: `${req.user.name} ${req.body.active ? 'activated' : 'deactivated'} "${target.name}"`,
        ipAddress: req.ip,
      })
    })
    tx()

    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id)
    res.json(serializeUserAuth(updated))
  }),
)

adminsRouter.use(authenticate, authorizeRoles('admin'))

adminsRouter.put(
  '/:id',
  validateBody(adminProfileSchema),
  asyncHandler(async (req, res) => {
    if (req.params.id !== req.user.id) {
      throw new AppError(403, 'You can only edit your own profile.')
    }
    const db = getDb()
    const { name, designation, email, phone } = req.body
    db.prepare('UPDATE users SET name = ?, designation = ?, email = ?, phone = ?, updated_at = ? WHERE id = ?').run(
      name,
      designation,
      email,
      phone,
      nowIso(),
      req.user.id,
    )
    recordAudit(db, {
      actor: req.user,
      action: 'UPDATE',
      entityType: 'admin',
      entityId: req.user.id,
      summary: `${name} updated "${name}"`,
      ipAddress: req.ip,
    })
    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id)
    res.json(serializeAdmin(updated))
  }),
)

module.exports = { usersRouter, adminsRouter }
