export const PASSWORD_HINT = 'Min 8 characters with uppercase, lowercase, number, and special character.'

export function validatePasswordStrength(value) {
  if (!value) return 'Password is required.'
  if (value.length < 8) return 'Password must be at least 8 characters.'
  if (new TextEncoder().encode(value).length > 72) return 'Password must not exceed 72 UTF-8 bytes.'
  if (!/[A-Z]/.test(value)) return 'Include at least one uppercase letter.'
  if (!/[a-z]/.test(value)) return 'Include at least one lowercase letter.'
  if (!/[0-9]/.test(value)) return 'Include at least one number.'
  if (!/[^A-Za-z0-9]/.test(value)) return 'Include at least one special character.'
  return undefined
}
