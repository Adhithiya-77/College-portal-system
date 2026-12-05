const fs = require('fs')
const path = require('path')
const Database = require('better-sqlite3')
const env = require('../config/env')

let dbInstance = null

function getDb() {
  if (dbInstance) return dbInstance

  const dir = path.dirname(env.dbPath)
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true })
  }

  dbInstance = new Database(env.dbPath)
  dbInstance.pragma('journal_mode = WAL')
  dbInstance.pragma('foreign_keys = ON')
  dbInstance.pragma('busy_timeout = 5000')
  return dbInstance
}

function closeDb() {
  if (dbInstance) {
    dbInstance.close()
    dbInstance = null
  }
}

module.exports = { getDb, closeDb }
