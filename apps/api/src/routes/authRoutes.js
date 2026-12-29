const express = require('express')
const bcrypt = require('bcrypt')
const jwt = require('jsonwebtoken')
const { z } = require('zod')
const env = require('../config/env')
const { getDb } = require('../db/connection')
const { authenticate, extractToken } = require('../middleware/auth')
const { validateBody } = require('../middleware/validate')
const { authLimiter, accountLoginLimiter } = require('../middleware/rateLimit')
const { consumeAccountToken } = require('../services/tokenService')
const { validateStrongPassword } = require('../utils/passwordPolicy')
const { AppError, asyncHandler } = require('../utils/errors')
const { serializeUserAuth } = require('../utils/serializers')
const { uid } = require('../utils/ids')
const { today, nowIso } = require('../utils/dates')
const { recordAudit } = require('../utils/audit')

const router = express.Router()

const loginSchema = z.object({
  loginId: z.string().trim().min(1, 'Enter your Login ID.').max(100),
  password: z.string().min(1, 'Enter your password.').max(1024),
  remember: z.boolean().optional().default(false),
})

const forgotPasswordSchema = z.object({
  loginId: z.string().trim().min(1, 'Login ID is required.'),
})

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required.'),
  newPassword: z.string().min(1, 'New password is required.'),
  confirmPassword: z.string().optional(),
})

const activateAccountSchema = z.object({
  token: z.string().trim().min(1, 'Activation token is required.'),
  password: z.string().min(1, 'Password is required.'),
  confirmPassword: z.string().min(1, 'Confirm password is required.'),
})

const resetPasswordSchema = z.object({
  token: z.string().trim().min(1, 'Reset token is required.'),
  password: z.string().min(1, 'New password is required.'),
  confirmPassword: z.string().min(1, 'Confirm password is required.'),
})

function cookieOptions(remember = false, token) {
  const opts = {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.cookieSecure,
    path: '/',
  }
  if (remember) {
    opts.maxAge = Math.max(0, jwt.decode(token).exp * 1000 - Date.now())
  }
  return opts
}

function signUserToken(userRow, remember = false) {
  const jti = uid('jti')
  const token = jwt.sign({ sub: userRow.id, role: userRow.role, jti, ver: userRow.session_version, rem: Boolean(remember) }, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn,
  })
  return { token, jti }
}

router.use((_req, res, next) => {
  res.set('Cache-Control', 'no-store, no-cache, must-revalidate, private')
  res.set('Pragma', 'no-cache')
  next()
})

router.post(
  '/login',
  authLimiter,
  validateBody(loginSchema),
  accountLoginLimiter,
  asyncHandler(async (req, res) => {
    const { loginId, password, remember } = req.body
    const db = getDb()

    const userRow = db.prepare('SELECT * FROM users WHERE login_id = ?').get(loginId.trim())
    if (!userRow) {
      throw new AppError(401, 'Incorrect Login ID or password.')
    }

    if (userRow.account_status === 'pending' || String(userRow.password_hash || '').startsWith('!')) {
      throw new AppError(403, 'Account is pending activation. Please activate your account using your activation token.')
    }

    if (!userRow.active || userRow.account_status === 'inactive') {
      throw new AppError(403, 'This account is deactivated. Contact the administrator.')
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

    const studentRow =
      userRow.role === 'student'
        ? db.prepare('SELECT * FROM students WHERE user_id = ?').get(userRow.id)
        : null

    const { token } = signUserToken(userRow, remember)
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

    res.cookie('cc_token', token, cookieOptions(remember, token))
    res.json({ user, token })
  }),
)

router.post(
  '/activate-account',
  authLimiter,
  validateBody(activateAccountSchema),
  asyncHandler(async (req, res) => {
    const { token, password, confirmPassword } = req.body
    validateStrongPassword(password, confirmPassword)

    const db = getDb()
    const passwordHash = await bcrypt.hash(password, env.bcryptRounds)
    const now = nowIso()

    let targetUser
    const tx = db.transaction(() => {
      const tokenRow = consumeAccountToken(db, { rawToken: token, purpose: 'activation' })
      targetUser = db.prepare('SELECT * FROM users WHERE id = ?').get(tokenRow.user_id)
      if (!targetUser) {
        throw new AppError(404, 'Account associated with this token was not found.')
      }
      if (!targetUser.active || targetUser.account_status === 'inactive') {
        throw new AppError(403, 'This account has been deactivated by the administrator.')
      }

      db.prepare(`
        UPDATE users
        SET password_hash = ?, account_status = 'active', active = 1,
            account_activated_at = ?, must_change_password = 0, password_changed_at = ?, updated_at = ?
        WHERE id = ?
      `).run(passwordHash, now, now, now, targetUser.id)

      db.prepare('UPDATE account_tokens SET invalidated_at = ? WHERE user_id = ? AND used_at IS NULL AND invalidated_at IS NULL').run(now, targetUser.id)

      recordAudit(db, {
        actor: { id: targetUser.id, name: targetUser.name, role: targetUser.role },
        action: 'ACTIVATE_ACCOUNT',
        entityType: 'user',
        entityId: targetUser.id,
        departmentId: targetUser.department_id,
        summary: `${targetUser.name} activated their account`,
        ipAddress: req.ip,
      })
    })
    tx()

    res.json({ message: 'Account activated successfully. You can now sign in with your password.' })
  }),
)

router.post(
  '/reset-password',
  authLimiter,
  validateBody(resetPasswordSchema),
  asyncHandler(async (req, res) => {
    const { token, password, confirmPassword } = req.body
    validateStrongPassword(password, confirmPassword)

    const db = getDb()
    const passwordHash = await bcrypt.hash(password, env.bcryptRounds)
    const now = nowIso()

    const tx = db.transaction(() => {
      const tokenRow = consumeAccountToken(db, { rawToken: token, purpose: 'password_reset' })
      const targetUser = db.prepare('SELECT * FROM users WHERE id = ?').get(tokenRow.user_id)
      if (!targetUser) {
        throw new AppError(404, 'Account associated with this token was not found.')
      }
      if (!targetUser.active || targetUser.account_status === 'inactive') {
        throw new AppError(403, 'This account is deactivated. Contact the administrator.')
      }

      db.prepare(`
        UPDATE users
        SET password_hash = ?, account_status = 'active', account_activated_at = COALESCE(account_activated_at, ?),
            must_change_password = 0, password_changed_at = ?, updated_at = ?
        WHERE id = ?
      `).run(passwordHash, now, now, now, targetUser.id)

      db.prepare('UPDATE account_tokens SET invalidated_at = ? WHERE user_id = ? AND used_at IS NULL AND invalidated_at IS NULL').run(now, targetUser.id)

      recordAudit(db, {
        actor: { id: targetUser.id, name: targetUser.name, role: targetUser.role },
        action: 'RESET_PASSWORD',
        entityType: 'user',
        entityId: targetUser.id,
        departmentId: targetUser.department_id,
        summary: `${targetUser.name} reset their password`,
        ipAddress: req.ip,
      })
    })
    tx()

    res.json({ message: 'Password reset successfully. You can now sign in.' })
  }),
)

router.post(
  '/logout',
  asyncHandler(async (req, res) => {
    const token = extractToken(req)
    const db = getDb()

    if (token) {
      try {
        const payload = jwt.verify(token, env.jwtSecret, { algorithms: ['HS256'] })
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

    res.clearCookie('cc_token', {
      httpOnly: true,
      sameSite: 'lax',
      secure: env.cookieSecure,
      path: '/',
    })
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
  authLimiter,
  authenticate,
  validateBody(changePasswordSchema),
  asyncHandler(async (req, res) => {
    const { currentPassword, newPassword, confirmPassword } = req.body
    validateStrongPassword(newPassword, confirmPassword)

    const db = getDb()
    const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id)
    const ok = await bcrypt.compare(currentPassword, userRow.password_hash)
    if (!ok) {
      throw new AppError(400, 'Current password is incorrect.')
    }

    const sameAsOld = await bcrypt.compare(newPassword, userRow.password_hash)
    if (sameAsOld) {
      throw new AppError(400, 'New password must be different from your current password.')
    }

    const hash = await bcrypt.hash(newPassword, env.bcryptRounds)
    const now = nowIso()

    const tx = db.transaction(() => {
      db.prepare('UPDATE users SET password_hash = ?, must_change_password = 0, password_changed_at = ?, updated_at = ? WHERE id = ?').run(
        hash,
        now,
        now,
        req.user.id,
      )

      db.prepare('UPDATE account_tokens SET invalidated_at = ? WHERE user_id = ? AND used_at IS NULL AND invalidated_at IS NULL').run(now, req.user.id)

      // Revoke the previous token jti and renew session cleanly.
      if (req.tokenPayload?.jti) {
        db.prepare(
          'INSERT OR IGNORE INTO revoked_tokens (jti, user_id, expires_at, revoked_at) VALUES (?, ?, ?, ?)',
        ).run(
          req.tokenPayload.jti,
          req.user.id,
          req.tokenPayload.exp || Math.floor(Date.now() / 1000) + 86400,
          now,
        )
      }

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
    })
    tx()

    const updatedRow = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id)
    const studentRow =
      updatedRow.role === 'student' ? db.prepare('SELECT * FROM students WHERE user_id = ?').get(updatedRow.id) : null
    const { token: freshToken } = signUserToken(updatedRow, Boolean(req.tokenPayload?.rem))

    res.cookie('cc_token', freshToken, cookieOptions(Boolean(req.tokenPayload?.rem), freshToken))
    res.json({
      message: 'Password updated successfully.',
      user: serializeUserAuth(updatedRow, studentRow),
      token: freshToken,
    })
  }),
)

router.post(
  '/forgot-password',
  authLimiter,
  validateBody(forgotPasswordSchema),
  asyncHandler(async (req, res) => {
    const { loginId } = req.body
    const db = getDb()
    const targetUser = db
      .prepare('SELECT id, login_id, name, role, department_id, active, account_status FROM users WHERE login_id = ?')
      .get(loginId.trim())

    if (targetUser && targetUser.active && targetUser.account_status === 'active') {
      db.prepare(`
        INSERT INTO notifications (
          id, title, message, notification_type, related_entity_type, related_entity_id,
          target_type, target_department_id, target_year, target_section, target_role, target_user_id,
          announcement_id, date, created_at
        ) VALUES (?, ?, ?, 'account', 'user', ?, 'role', NULL, NULL, NULL, 'admin', NULL, NULL, ?, ?)
      `).run(
        uid('n'),
        'Password reset request',
        `Reset requested for Login ID ${targetUser.login_id} (${targetUser.name}).`,
        targetUser.id,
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
