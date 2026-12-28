const express = require('express')
const cors = require('cors')
const helmet = require('helmet')
const cookieParser = require('cookie-parser')
const path = require('path')
const fs = require('fs')
const env = require('./config/env')
const { getDb } = require('./db/connection')
const { AppError } = require('./utils/errors')
const { apiLimiter } = require('./middleware/rateLimit')
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler')

const authRoutes = require('./routes/authRoutes')
const departmentRoutes = require('./routes/departmentRoutes')
const studentRoutes = require('./routes/studentRoutes')
const teacherRoutes = require('./routes/teacherRoutes')
const hodRoutes = require('./routes/hodRoutes')
const { usersRouter, adminsRouter } = require('./routes/userRoutes')
const announcementRoutes = require('./routes/announcementRoutes')
const clubRoutes = require('./routes/clubRoutes')
const eventRoutes = require('./routes/eventRoutes')
const { router: notificationRoutes } = require('./routes/notificationRoutes')
const dashboardRoutes = require('./routes/dashboardRoutes')
const adminRoutes = require('./routes/adminRoutes')
const classRoutes = require('./routes/classRoutes')
const attendanceRoutes = require('./routes/attendanceRoutes')
const leaveRoutes = require('./routes/leaveRoutes')
const academicRoutes = require('./routes/academicRoutes')

function isLocalViteOrigin(origin) {
  if (env.nodeEnv === 'production') return false
  try {
    const url = new URL(origin)
    const port = Number(url.port)
    return (
      url.protocol === 'http:' &&
      ['localhost', '127.0.0.1'].includes(url.hostname) &&
      port >= 5173 &&
      port <= 5199
    )
  } catch {
    return false
  }
}

function createApp() {
  const app = express()

  app.disable('x-powered-by')
  app.set('trust proxy', /^\d+$/.test(env.trustProxy) ? Number(env.trustProxy) : env.trustProxy || false)
  app.use(helmet())
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || env.corsOrigins.includes(origin) || isLocalViteOrigin(origin)) {
          return callback(null, true)
        }
        return callback(new AppError(403, 'Origin not allowed by CORS policy.'))
      },
      credentials: true,
    }),
  )

  // CORS alone does not block simple cross-site form submissions with cookies.
  app.use('/api', (req, _res, next) => {
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && req.get('Sec-Fetch-Site') === 'cross-site') {
      return next(new AppError(403, 'Cross-site requests are not allowed.'))
    }
    next()
  })

  app.use(express.json({ limit: '1mb' }))
  app.use(cookieParser())
  app.use('/api', (_req, res, next) => {
    res.set('Cache-Control', 'no-store')
    next()
  })
  app.get('/api/health', (_req, res) => {
    try {
      getDb().prepare('SELECT 1').get()
    } catch {
      return res.status(503).json({ status: 'unavailable', service: 'campusconnect-backend' })
    }
    res.json({ status: 'ok', service: 'campusconnect-backend' })
  })
  app.use('/api', apiLimiter)

  app.use('/api/auth', authRoutes)
  app.use('/api/departments', departmentRoutes)
  app.use('/api/students', studentRoutes)
  app.use('/api/teachers', teacherRoutes)
  app.use('/api/hods', hodRoutes)
  app.use('/api/users', usersRouter)
  app.use('/api/admins', adminsRouter)
  app.use('/api/announcements', announcementRoutes)
  app.use('/api/clubs', clubRoutes)
  app.use('/api/events', eventRoutes)
  app.use('/api/notifications', notificationRoutes)
  app.use('/api/classes', classRoutes)
  app.use('/api/attendance', attendanceRoutes)
  app.use('/api/leave', leaveRoutes)
  app.use('/api/academics', academicRoutes)
  app.use('/api/admin', adminRoutes)
  app.use('/api', dashboardRoutes)

  if (env.serveFrontend) {
    const dist = path.resolve(__dirname, '../../frontend/dist')
    const index = path.join(dist, 'index.html')
    if (!fs.existsSync(index)) throw new Error('Frontend build is missing. Run npm run build before starting production.')
    app.use('/assets', express.static(path.join(dist, 'assets'), { immutable: true, maxAge: '1y', fallthrough: false }))
    app.use(express.static(dist, { index: false, maxAge: 0 }))
    app.get('*', (req, res, next) => {
      if (req.path === '/api' || req.path.startsWith('/api/') || req.path.split('/').some(part => part.startsWith('.')) || path.extname(req.path) || !req.accepts('html')) return next()
      res.set('Cache-Control', 'no-cache')
      res.sendFile(index)
    })
  }

  app.use(notFoundHandler)
  app.use(errorHandler)

  return app
}

module.exports = { createApp }
