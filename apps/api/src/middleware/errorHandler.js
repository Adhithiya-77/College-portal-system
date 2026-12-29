const env = require('../config/env')
const { AppError } = require('../utils/errors')

function notFoundHandler(_req, res) {
  res.status(404).json({ message: 'Route not found.' })
}

function errorHandler(err, _req, res, _next) {
  if (err instanceof AppError) {
    return res.status(err.status).json({
      message: err.message,
      ...(err.details ? { errors: err.details } : {}),
    })
  }

  if (err?.code === 'SQLITE_CONSTRAINT_UNIQUE') {
    return res.status(409).json({ message: 'A record with this unique identifier already exists.' })
  }
  if (err?.code === 'SQLITE_CONSTRAINT_FOREIGNKEY') {
    return res.status(400).json({ message: 'Referenced record does not exist or is still linked.' })
  }
  if (err?.code === 'SQLITE_CONSTRAINT_TRIGGER' && /^(Attendance history|Invalid department HOD|Remove the department HOD assignment)/.test(err.message)) {
    return res.status(409).json({ message: 'This record is linked to retained history or an assignment. Deactivate the account or remove its assignment instead.' })
  }
  if (err?.type === 'entity.parse.failed') return res.status(400).json({ message: 'Invalid JSON request body.' })
  if (err?.type === 'entity.too.large') return res.status(413).json({ message: 'Request body is too large.' })

  if (env.nodeEnv !== 'test') {
    console.error('[Error]', { name: err.name, code: err.code || 'UNEXPECTED_ERROR', status: err.status || 500 })
  }

  const status = err.status || 500
  const message =
    env.nodeEnv === 'production' && status >= 500
      ? 'Internal server error.'
      : err.message || 'Internal server error.'

  res.status(status).json({ message })
}

module.exports = { notFoundHandler, errorHandler }
