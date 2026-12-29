const { AppError } = require('../utils/errors')

function validateBody(schema) {
  return (req, _res, next) => {
    const parsed = schema.safeParse(req.body)
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0]
      const message = firstIssue?.message || 'Invalid request payload.'
      return next(new AppError(400, message, parsed.error.issues))
    }
    req.body = parsed.data
    next()
  }
}

module.exports = { validateBody }
