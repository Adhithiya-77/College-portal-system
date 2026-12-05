const env = require('./config/env')
const { initializeDatabase } = require('./db/init')
const { createApp } = require('./app')

async function start() {
  await initializeDatabase()
  const app = createApp()

  app.listen(env.port, () => {
    console.log(`CampusConnect backend listening on http://localhost:${env.port}`)
  })
}

start().catch((err) => {
  console.error('Failed to start server:', err)
  process.exit(1)
})
