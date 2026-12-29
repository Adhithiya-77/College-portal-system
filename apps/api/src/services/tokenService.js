const crypto = require('crypto')
const { uid } = require('../utils/ids')
const { nowIso } = require('../utils/dates')
const { AppError } = require('../utils/errors')

const DEFAULT_TTL_HOURS = {
  activation: 24,
  password_reset: 2,
}

function hashToken(rawToken) {
  return crypto.createHash('sha256').update(String(rawToken)).digest('hex')
}

function issueAccountToken(db, { userId, purpose, createdBy = null, ttlHours } = {}) {
  const rawToken = crypto.randomBytes(24).toString('base64url')
  const tokenHash = hashToken(rawToken)
  const now = nowIso()
  const hours = ttlHours ?? DEFAULT_TTL_HOURS[purpose] ?? 24
  const expiresAt = new Date(Date.now() + hours * 60 * 60 * 1000).toISOString()

  // Invalidate any previous active tokens of the same purpose for this user.
  db.prepare(`
    UPDATE account_tokens
    SET invalidated_at = ?
    WHERE user_id = ? AND purpose = ? AND used_at IS NULL AND invalidated_at IS NULL
  `).run(now, userId, purpose)

  db.prepare(`
    INSERT INTO account_tokens (id, user_id, token_hash, purpose, expires_at, used_at, invalidated_at, created_by, created_at)
    VALUES (?, ?, ?, ?, ?, NULL, NULL, ?, ?)
  `).run(uid('tok'), userId, tokenHash, purpose, expiresAt, createdBy, now)

  return { rawToken, expiresAt }
}

function consumeAccountToken(db, { rawToken, purpose }) {
  if (!rawToken || typeof rawToken !== 'string') {
    throw new AppError(400, 'A valid token is required.')
  }

  const tokenHash = hashToken(rawToken.trim())
  const row = db
    .prepare('SELECT * FROM account_tokens WHERE token_hash = ? AND purpose = ?')
    .get(tokenHash, purpose)

  if (!row) {
    throw new AppError(400, 'Invalid or unrecognized token.')
  }
  if (row.invalidated_at) {
    throw new AppError(400, 'This token has been replaced or invalidated.')
  }
  if (row.used_at) {
    throw new AppError(400, 'This token has already been used.')
  }
  if (row.expires_at <= nowIso()) {
    throw new AppError(400, 'This token has expired. Request a new one from your administrator or HOD.')
  }

  const now = nowIso()
  const updated = db
    .prepare('UPDATE account_tokens SET used_at = ? WHERE id = ? AND used_at IS NULL AND invalidated_at IS NULL')
    .run(now, row.id)

  if (updated.changes !== 1) {
    throw new AppError(400, 'This token has already been used.')
  }

  return row
}

module.exports = {
  hashToken,
  issueAccountToken,
  consumeAccountToken,
}
