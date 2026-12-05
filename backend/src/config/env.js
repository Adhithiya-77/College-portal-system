const path = require('path')
const dotenv = require('dotenv')

dotenv.config({ path: path.resolve(__dirname, '../../.env') })

const required = (name, fallback) => {
  const value = process.env[name] ?? fallback
  if (value === undefined || value === '') {
    throw new Error(`Missing required environment variable: ${name}`)
  }
  return value
}

const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT || 5000),
  corsOrigins: (process.env.CORS_ORIGIN || 'http://localhost:5173')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean),
  dbPath: path.resolve(__dirname, '../../', process.env.DB_PATH || './data/campusconnect.db'),
  seedDemoData: process.env.SEED_DEMO_DATA === 'true',
  jwtSecret: required('JWT_SECRET'),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '8h',
  cookieSecure: process.env.COOKIE_SECURE === 'true',
  bcryptRounds: Number(process.env.BCRYPT_ROUNDS || 10),
  defaultUserPassword: process.env.DEFAULT_USER_PASSWORD || 'Welcome@123',
  admin: {
    adminId: required('ADMIN_ID'),
    password: required('ADMIN_PASSWORD'),
    name: process.env.ADMIN_NAME || 'Portal Administrator',
    email: process.env.ADMIN_EMAIL || 'admin@campusconnect.edu',
    phone: process.env.ADMIN_PHONE || '9840012345',
    designation: process.env.ADMIN_DESIGNATION || 'Portal Administrator',
  },
}

if (env.jwtSecret.length < 32 && env.nodeEnv === 'production') {
  throw new Error('JWT_SECRET must be at least 32 characters in production.')
}

module.exports = env
