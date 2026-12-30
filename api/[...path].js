const { createApp } = require('../apps/api/src/app')
const { initializeDatabase } = require('../apps/api/src/db/init')
const { closeDb } = require('../apps/api/src/db/connection')

const app = createApp()
let ready

// Share initialization across simultaneous cold-start requests.
module.exports = async function handler(req, res) {
  try {
    ready ??= initializeDatabase().catch(error => {
      closeDb()
      ready = undefined
      throw error
    })
    await ready
  } catch (error) {
    console.error('Database initialization failed', error.code || error.name)
    res.setHeader('Cache-Control', 'no-store')
    return res.status(503).json({ status: 'unavailable', service: 'campusconnect-backend' })
  }
  return app(req, res)
}
