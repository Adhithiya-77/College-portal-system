const express = require('express')
const bcrypt = require('bcrypt')
const jwt = require('jsonwebtoken')
const { z } = require('zod')
const env = require('../config/env')
const { getDb } = require('../db/connection')
const { authenticate, extractToken } = require('../middleware/auth')
const { validateBody } = require('../middleware/validate')
const { authLimiter } = require('../middleware/rateLimit')
const { AppError, asyncHandler } = require('../utils/errors')
const { serializeUserAuth } = require('../utils/serializers')
const { uid } = require('../utils/ids')
const { today, nowIso } = require('../utils/dates')
const { recordAudit } = require('../utils/audit')

const router = express.Router()

const loginSchema = z.object({
  loginId: z.string().trim().min(1, 'Enter your Login ID.'),
  password: z.string().min(1, 'Enter your password.'),
})

const forgotPasswordSchema = z.object({
  loginId: z.string().trim().min(1, 'Login ID is required.'),
})

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required.'),
  newPassword: z.string().min(6, 'New password must be at least 6 characters.'),
})

function cookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.cookieSecure,
    maxAge: 8 * 60 * 60 * 1000,
    path: '/',
  }
}

router.post(
  '/login',
  authLimiter,
  validateBody(loginSchema),
  asyncHandler(async (req, res) => {
    const { loginId, password } = req.body
    const db = getDb()

    const userRow = db.prepare('SELECT * FROM users WHERE login_id = ?').get(loginId.trim())
    if (!userRow) {
      throw new AppError(401, 'Incorrect Login ID or password.')
    }

    const match = await bcrypt.compare(password, userRow.password_hash)
    if (!match) {
      recordAudit(db, {
        actor: { id: userRow.id, name: userRow.name, role: userRow.role },
        action: 'LOGIN_FAILED',
        entityType: 'auth',
        entityId: userRow.id,
        departmentId: userRow.department_id,
        summary: `Failed login attempt for ${userRow.login_id}`,
        ipAddress: req.ip,
      })
      throw new AppError(401, 'Incorrect Login ID or password.')
    }

    if (!userRow.active) {
      throw new AppError(403, 'This account is deactivated. Contact the administrator.')
    }

    const studentRow =
      userRow.role === 'student'
        ? db.prepare('SELECT * FROM students WHERE user_id = ?').get(userRow.id)
        : null

    const jti = uid('jti')
    const token = jwt.sign({ sub: userRow.id, role: userRow.role, jti }, env.jwtSecret, {
      expiresIn: env.jwtExpiresIn,
    })

    const user = serializeUserAuth(userRow, studentRow)

    recordAudit(db, {
      actor: user,
      action: 'LOGIN',
      entityType: 'auth',
      entityId: user.id,
      departmentId: user.departmentId || null,
      summary: `${user.name} (${user.role}) signed in`,
      ipAddress: req.ip,
    })

    res.cookie('cc_token', token, cookieOptions())
    res.json({ user, token })
  }),
)

router.post(
  '/logout',
  asyncHandler(async (req, res) => {
    const token = extractToken(req)
    const db = getDb()

    if (token) {
      try {
        const payload = jwt.verify(token, env.jwtSecret)
        if (payload?.jti) {
          db.prepare(
            'INSERT OR IGNORE INTO revoked_tokens (jti, user_id, expires_at, revoked_at) VALUES (?, ?, ?, ?)',
          ).run(payload.jti, payload.sub || null, payload.exp || Math.floor(Date.now() / 1000) + 86400, nowIso())
        }
        if (payload?.sub) {
          const userRow = db.prepare('SELECT id, name, role, department_id FROM users WHERE id = ?').get(payload.sub)
          if (userRow) {
            recordAudit(db, {
              actor: { id: userRow.id, name: userRow.name, role: userRow.role },
              action: 'LOGOUT',
              entityType: 'auth',
              entityId: userRow.id,
              departmentId: userRow.department_id,
              summary: `${userRow.name} signed out`,
              ipAddress: req.ip,
            })
          }
        }
      } catch {
        // Ignore invalid/expired tokens during logout; still clear cookie
      }
    }

    res.clearCookie('cc_token', { path: '/' })
    res.json({ message: 'Logged out successfully.' })
  }),
)

router.get(
  '/me',
  authenticate,
  asyncHandler(async (req, res) => {
    res.json({ user: req.user })
  }),
)

router.post(
  '/change-password',
  authenticate,
  validateBody(changePasswordSchema),
  asyncHandler(async (req, res) => {
    const { currentPassword, newPassword } = req.body
    const db = getDb()

    const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id)
    const ok = await bcrypt.compare(currentPassword, userRow.password_hash)
    if (!ok) {
      throw new AppError(400, 'Current password is incorrect.')
    }

    const hash = await bcrypt.hash(newPassword, env.bcryptRounds)
    const now = nowIso()
    db.prepare('UPDATE users SET password_hash = ?, must_change_password = 0, updated_at = ? WHERE id = ?').run(
      hash,
      now,
      req.user.id,
    )

    db.prepare(`
      INSERT INTO notifications (
        id, title, message, notification_type, related_entity_type, related_entity_id,
        target_type, target_department_id, target_year, target_section, target_role, target_user_id,
        announcement_id, date, created_at
      ) VALUES (?, 'Password updated', 'Your account password was changed successfully.', 'account', 'user', ?, 'user', NULL, NULL, NULL, NULL, ?, NULL, ?, ?)
    `).run(uid('n'), req.user.id, req.user.id, today(), now)

    recordAudit(db, {
      actor: req.user,
      action: 'CHANGE_PASSWORD',
      entityType: 'user',
      entityId: req.user.id,
      departmentId: req.user.departmentId || null,
      summary: `${req.user.name} changed their password`,
      ipAddress: req.ip,
    })

    const updatedRow = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id)
    const studentRow =
      updatedRow.role === 'student' ? db.prepare('SELECT * FROM students WHERE user_id = ?').get(updatedRow.id) : null
    res.json({ message: 'Password updated successfully.', user: serializeUserAuth(updatedRow, studentRow) })
  }),
)

router.post(
  '/forgot-password',
  authLimiter,
  validateBody(forgotPasswordSchema),
  asyncHandler(async (req, res) => {
    const { loginId } = req.body
    const db = getDb()
    const targetUser = db.prepare('SELECT id, login_id, name, role, department_id FROM users WHERE login_id = ?').get(loginId.trim())

    if (targetUser) {
      db.prepare(`
        INSERT INTO notifications (
          id, title, message, target_type, target_department_id, target_year,
          target_section, target_role, target_user_id, announcement_id, date, created_at
        ) VALUES (?, ?, ?, 'role', NULL, NULL, NULL, 'admin', NULL, NULL, ?, ?)
      `).run(
        uid('n'),
        'Password reset request',
        `Reset requested for Login ID ${targetUser.login_id} (${targetUser.name}).`,
        today(),
        nowIso(),
      )

      recordAudit(db, {
        actor: { id: targetUser.id, name: targetUser.name, role: targetUser.role },
        action: 'PASSWORD_RESET_REQUEST',
        entityType: 'auth',
        entityId: targetUser.id,
        departmentId: targetUser.department_id,
        summary: `Password reset requested for ${targetUser.login_id}`,
        ipAddress: req.ip,
      })
    }

    res.json({ message: 'If the Login ID is registered, a reset request has been sent to the administrator.' })
  }),
)

module.exports = router
