const { AppError } = require('./errors')

function validateStrongPassword(password, confirmPassword) {
  if (typeof password !== 'string' || password.length === 0) {
    throw new AppError(400, 'Password is required.')
  }
  if (password.length < 8) {
    throw new AppError(400, 'Password must be at least 8 characters long.')
  }
  if (Buffer.byteLength(password, 'utf8') > 72) {
    throw new AppError(400, 'Password must not exceed 72 UTF-8 bytes.')
  }
  if (!/[A-Z]/.test(password)) {
    throw new AppError(400, 'Password must include at least one uppercase letter.')
  }
  if (!/[a-z]/.test(password)) {
    throw new AppError(400, 'Password must include at least one lowercase letter.')
  }
  if (!/[0-9]/.test(password)) {
    throw new AppError(400, 'Password must include at least one number.')
  }
  if (!/[^A-Za-z0-9]/.test(password)) {
    throw new AppError(400, 'Password must include at least one special character.')
  }
  if (confirmPassword !== undefined && password !== confirmPassword) {
    throw new AppError(400, 'Password and confirmation password do not match.')
  }
}

module.exports = { validateStrongPassword }
