const express = require('express')
const { z } = require('zod')
const { getDb } = require('../db/connection')
const { authenticate, authorizeRoles } = require('../middleware/auth')
const { validateBody } = require('../middleware/validate')
const { AppError, asyncHandler } = require('../utils/errors')
const { serializeUserAuth } = require('../utils/serializers')
const { issueAccountToken } = require('../services/tokenService')
const { uid } = require('../utils/ids')
const { today, nowIso } = require('../utils/dates')
const { recordAudit } = require('../utils/audit')

const router = express.Router()

const statusSchema = z.object({
  active: z.boolean(),
})

router.use(authenticate, authorizeRoles('admin'))

router.get(
  '/dashboard',
  asyncHandler(async (_req, res) => {
    const db = getDb()
    const d = today()
    res.json({
      totalStudents: db.prepare("SELECT COUNT(*) AS c FROM users WHERE role = 'student'").get().c,
      totalTeachers: db.prepare("SELECT COUNT(*) AS c FROM users WHERE role = 'teacher'").get().c,
      totalHods: db.prepare("SELECT COUNT(*) AS c FROM users WHERE role = 'hod'").get().c,
      totalDepartments: db.prepare('SELECT COUNT(*) AS c FROM departments').get().c,
      activeUsers: db.prepare('SELECT COUNT(*) AS c FROM users WHERE active = 1').get().c,
      inactiveUsers: db.prepare('SELECT COUNT(*) AS c FROM users WHERE active = 0').get().c,
      totalAnnouncements: db.prepare('SELECT COUNT(*) AS c FROM announcements').get().c,
      totalClubs: db.prepare('SELECT COUNT(*) AS c FROM clubs').get().c,
      totalEvents: db.prepare('SELECT COUNT(*) AS c FROM events').get().c,
      upcomingEvents: db.prepare("SELECT COUNT(*) AS c FROM events WHERE status != 'cancelled' AND date >= ?").get(d).c,
      totalRegistrations: db.prepare('SELECT COUNT(*) AS c FROM event_registrations').get().c,
    })
  }),
)

router.get(
  '/users',
  asyncHandler(async (_req, res) => {
    const db = getDb()
    const rows = db.prepare('SELECT * FROM users ORDER BY role ASC, name ASC').all()
    const studentsById = new Map(db.prepare('SELECT * FROM students').all().map((s) => [s.user_id, s]))
    res.json(rows.map((u) => serializeUserAuth(u, studentsById.get(u.id))))
  }),
)

router.put(
  '/users/:id/status',
  validateBody(statusSchema),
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

router.get(
  '/activity-logs',
  asyncHandler(async (req, res) => {
    const db = getDb()
    const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 200)
    const rows = db.prepare('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT ?').all(limit)
    res.json(
      rows.map((r) => ({
        id: r.id,
        actorId: r.actor_id,
        actorName: r.actor_name,
        actorRole: r.actor_role,
        departmentId: r.department_id || '',
        action: r.action,
        entityType: r.entity_type,
        entityId: r.entity_id,
        summary: r.summary,
        date: r.date,
        createdAt: r.created_at,
      })),
    )
  }),
)

router.post(
  '/users/:id/reset-token',
  asyncHandler(async (req, res) => {
    const db = getDb()
    const target = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id)
    if (!target) throw new AppError(404, 'User not found.')
    if (!target.active || target.account_status === 'inactive') {
      throw new AppError(400, 'Cannot issue a reset token for an inactive account.')
    }

    let issued
    const tx = db.transaction(() => {
      issued = issueAccountToken(db, {
        userId: target.id,
        purpose: 'password_reset',
        createdBy: req.user.id,
      })
      recordAudit(db, {
        actor: req.user,
        action: 'ISSUE_RESET_TOKEN',
        entityType: 'user',
        entityId: target.id,
        departmentId: target.department_id,
        summary: `${req.user.name} issued a password reset token for ${target.login_id}`,
        ipAddress: req.ip,
      })
    })
    tx()

    res.json({
      loginId: target.login_id,
      resetToken: issued.rawToken,
      expiresAt: issued.expiresAt,
    })
  }),
)

module.exports = router
