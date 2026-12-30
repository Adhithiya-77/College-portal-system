const path = require('path')
const dotenv = require('dotenv')
const jwt = require('jsonwebtoken')

if (process.env.VERCEL !== '1') {
  dotenv.config({ path: path.resolve(__dirname, '../../.env') })
}

const required = (name, fallback) => {
  const value = process.env[name] ?? fallback
  if (value === undefined || value === '') {
    throw new Error(`Missing required environment variable: ${name}`)
  }
  return value
}

const onVercel = process.env.VERCEL === '1'
const databaseUrl = process.env.NODE_ENV === 'test' ? undefined : process.env.LIBSQL_URL
const portalHosts = [process.env.VERCEL_URL, process.env.VERCEL_PROJECT_PRODUCTION_URL, process.env.VERCEL_BRANCH_URL].filter(Boolean)
const defaultOrigin = onVercel && portalHosts.length
  ? portalHosts.map(host => 'https://' + host).join(',')
  : 'http://localhost:5173'

if (onVercel || databaseUrl) {
  if (!URL.canParse(databaseUrl) || !['libsql:', 'https:'].includes(new URL(databaseUrl).protocol)) {
    throw new Error('Set LIBSQL_URL to the hosted database URL.')
  }
  required('LIBSQL_AUTH_TOKEN')
}

const env = {
  databaseUrl,
  databaseToken: process.env.LIBSQL_AUTH_TOKEN,
  nodeEnv: onVercel ? 'production' : process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT || 5000),
  corsOrigins: (process.env.CORS_ORIGIN || defaultOrigin)
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean),
  dbPath: path.resolve(__dirname, '../../', process.env.DB_PATH || './data/campusconnect.db'),
  jwtSecret: required('JWT_SECRET'),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '8h',
  cookieSecure: onVercel || (process.env.COOKIE_SECURE === undefined ? process.env.NODE_ENV === 'production' : process.env.COOKIE_SECURE === 'true'),
  trustProxy: process.env.TRUST_PROXY || (onVercel ? '1' : ''),
  serveFrontend: !onVercel && (process.env.SERVE_FRONTEND === 'true' || (process.env.SERVE_FRONTEND === undefined && process.env.NODE_ENV === 'production')),
  bcryptRounds: Number(process.env.BCRYPT_ROUNDS || 10),
  admin: {
    adminId: required('ADMIN_ID'),
    password: required('ADMIN_PASSWORD'),
    name: process.env.ADMIN_NAME || 'Portal Administrator',
    email: process.env.ADMIN_EMAIL || 'admin@campusconnect.edu',
    phone: process.env.ADMIN_PHONE || '9840012345',
    designation: process.env.ADMIN_DESIGNATION || 'Portal Administrator',
  },
}

if (!['development', 'test', 'production'].includes(env.nodeEnv)) throw new Error('NODE_ENV must be development, test or production.')
if (!Number.isInteger(env.port) || env.port < 1 || env.port > 65535) throw new Error('PORT must be a valid TCP port.')
if (!Number.isInteger(env.bcryptRounds) || env.bcryptRounds < (env.nodeEnv === 'test' ? 4 : 10) || env.bcryptRounds > 15) {
  throw new Error('BCRYPT_ROUNDS must be an integer from 10 to 15 (4 to 15 in tests).')
}
for (const origin of env.corsOrigins) {
  const url = new URL(origin)
  if (!['http:', 'https:'].includes(url.protocol) || url.origin !== origin) throw new Error('CORS_ORIGIN must contain exact HTTP(S) origins.')
}
try {
  const probe = jwt.decode(jwt.sign({}, env.jwtSecret, { expiresIn: env.jwtExpiresIn }))
  if (!Number.isFinite(probe.exp) || probe.exp <= probe.iat) throw new Error('Invalid lifetime')
} catch {
  throw new Error('JWT_EXPIRES_IN must specify a positive session lifetime, for example 8h.')
}
if (env.nodeEnv === 'production') {
  if (env.jwtSecret.length < 32 || /replace|example|change.?me/i.test(env.jwtSecret)) {
    throw new Error('JWT_SECRET must be a unique secret of at least 32 characters in production.')
  }
  if (!env.cookieSecure) throw new Error('COOKIE_SECURE must be true in production; terminate HTTPS at the reverse proxy.')
  if ((!process.env.CORS_ORIGIN && !(onVercel && portalHosts.length)) || env.corsOrigins.length === 0 || env.corsOrigins.some(origin => !origin.startsWith('https://'))) {
    throw new Error('CORS_ORIGIN must explicitly list HTTPS origins in production.')
  }
  if (env.admin.password.length < 12 || Buffer.byteLength(env.admin.password, 'utf8') > 72 || /replace|example|change.?me/i.test(env.admin.password)) {
    throw new Error('ADMIN_PASSWORD must be a unique password of 12 characters or more, at most 72 UTF-8 bytes.')
  }
}

module.exports = env
