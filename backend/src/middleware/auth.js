const jwt = require('jsonwebtoken')
const env = require('../config/env')
const { getDb } = require('../db/connection')
const { AppError } = require('../utils/errors')
const { serializeUserAuth } = require('../utils/serializers')

function extractToken(req) {
  const authHeader = req.headers.authorization || ''
  if (authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim()
    if (token) return token
  }
  if (req.cookies?.cc_token) {
    return req.cookies.cc_token
  }
  return null
}

function loadAuthenticatedUser(db, userId) {
  const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(userId)
  if (!userRow) return null
  const studentRow =
    userRow.role === 'student'
      ? db.prepare('SELECT * FROM students WHERE user_id = ?').get(userRow.id)
      : null
  return { row: userRow, user: serializeUserAuth(userRow, studentRow) }
}

function authenticate(req, _res, next) {
  const token = extractToken(req)
  if (!token) {
    return next(new AppError(401, 'Authentication required.'))
  }

  let payload
  try {
    payload = jwt.verify(token, env.jwtSecret, { algorithms: ['HS256'] })
  } catch {
    return next(new AppError(401, 'Invalid or expired session. Please sign in again.'))
  }

  const db = getDb()
  if (payload.jti) {
    const revoked = db.prepare('SELECT 1 FROM revoked_tokens WHERE jti = ?').get(payload.jti)
    if (revoked) {
      return next(new AppError(401, 'Session has been logged out. Please sign in again.'))
    }
  }

  const loaded = loadAuthenticatedUser(db, payload.sub)
  if (!loaded) {
    return next(new AppError(401, 'User account not found.'))
  }
  if ((payload.ver ?? 0) !== loaded.row.session_version) {
    return next(new AppError(401, 'Session has been revoked. Please sign in again.'))
  }
  if (loaded.user.accountStatus === 'pending') {
    return next(new AppError(403, 'Account is pending activation. Please activate your account first.'))
  }
  if (!loaded.user.active || loaded.user.accountStatus === 'inactive') {
    return next(new AppError(403, 'This account is deactivated. Contact the administrator.'))
  }
  if (payload.role && payload.role !== loaded.user.role) {
    return next(new AppError(401, 'Session role mismatch. Please sign in again.'))
  }
  if (loaded.user.mustChangePassword && req.baseUrl !== '/api/auth') {
    return next(new AppError(403, 'Password change required before accessing portal resources.'))
  }

  req.user = loaded.user
  req.tokenPayload = payload
  next()
}

function authorizeRoles(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new AppError(401, 'Authentication required.'))
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(new AppError(403, 'You do not have permission to perform this action.'))
    }
    next()
  }
}

function assertDepartmentAccess(actor, targetDepartmentId) {
  if (actor.role === 'admin') return
  if (!actor.departmentId) {
    throw new AppError(403, 'You are not assigned to any department.')
  }
  if (!targetDepartmentId || actor.departmentId !== targetDepartmentId) {
    throw new AppError(403, 'Access denied for records outside your department.')
  }
}

module.exports = {
  extractToken,
  authenticate,
  authorizeRoles,
  assertDepartmentAccess,
}
