const express = require('express')
const cors = require('cors')
const helmet = require('helmet')
const cookieParser = require('cookie-parser')
const env = require('./config/env')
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

  app.set('trust proxy', 1)
  app.use(helmet())
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || env.corsOrigins.includes(origin) || isLocalViteOrigin(origin)) {
          return callback(null, true)
        }
        return callback(new Error('Origin not allowed by CORS policy.'))
      },
      credentials: true,
    }),
  )

  app.use(express.json({ limit: '1mb' }))
  app.use(cookieParser())
  app.use('/api', (_req, res, next) => {
    res.set('Cache-Control', 'no-store')
    next()
  })
  app.use('/api', apiLimiter)

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'campusconnect-backend' })
  })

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

  app.use(notFoundHandler)
  app.use(errorHandler)

  return app
}

module.exports = { createApp }
