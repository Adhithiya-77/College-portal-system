const env = require('../config/env')
const { AppError } = require('../utils/errors')

function notFoundHandler(req, res) {
  res.status(404).json({ message: `Route ${req.method} ${req.originalUrl} not found.` })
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

  if (env.nodeEnv !== 'test') {
    console.error('[Error]', err)
  }

  const status = err.status || 500
  const message =
    env.nodeEnv === 'production' && status >= 500
      ? 'Internal server error.'
      : err.message || 'Internal server error.'

  res.status(status).json({ message })
}

module.exports = { notFoundHandler, errorHandler }
