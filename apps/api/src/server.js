const env = require('./config/env')
const { initializeDatabase } = require('./db/init')
const { createApp } = require('./app')
const { closeDb } = require('./db/connection')

async function start() {
  const app = createApp()
  await initializeDatabase()

  const server = app.listen(env.port, () => {
    console.log(`CampusConnect backend listening on http://localhost:${env.port}`)
  })
  server.on('error', (error) => {
    console.error('HTTP server failed:', error.code || error.name)
    closeDb()
    process.exitCode = 1
  })
  let stopping = false
  function shutdown(signal) {
    if (stopping) return
    stopping = true
    console.log(`Received ${signal}; closing HTTP server and database.`)
    const timeout = setTimeout(() => {
      server.closeAllConnections()
      closeDb()
      process.exit(1)
    }, 10000)
    timeout.unref()
    server.close(() => {
      clearTimeout(timeout)
      closeDb()
    })
    server.closeIdleConnections()
  }
  process.once('SIGTERM', () => shutdown('SIGTERM'))
  process.once('SIGINT', () => shutdown('SIGINT'))
  return server
}

start().catch((err) => {
  console.error('Failed to start server:', env.nodeEnv === 'production' ? err.code || err.name : err.message)
  closeDb()
  process.exit(1)
})
