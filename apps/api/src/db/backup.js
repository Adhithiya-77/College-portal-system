const fs = require('fs')
const path = require('path')
const Database = require('better-sqlite3')
const env = require('../config/env')

async function backupDatabase(destination) {
  if (env.databaseUrl) throw new Error('Use the hosted database backup service for LIBSQL_URL.')
  if (!destination) throw new Error('Supply a backup destination: npm run backup --workspace=campusconnect-backend -- /secure/path/backup.db')
  const target = path.resolve(destination)
  if (target === env.dbPath) throw new Error('Backup destination must differ from DB_PATH.')
  const source = new Database(env.dbPath, { readonly: true, fileMustExist: true })
  let reserved = false
  try {
    fs.mkdirSync(path.dirname(target), { recursive: true })
    // Never overwrite a previous backup. Restrict access on POSIX hosts.
    fs.closeSync(fs.openSync(target, 'wx', 0o600))
    reserved = true
    await source.backup(target)
    const copy = new Database(target, { readonly: true, fileMustExist: true })
    try {
      if (copy.pragma('integrity_check', { simple: true }) !== 'ok' || copy.pragma('foreign_key_check').length) {
        throw new Error('Backup integrity validation failed.')
      }
    } finally {
      copy.close()
    }
    console.log('SQLite backup completed and verified.')
    return target
  } catch (error) {
    if (reserved) fs.unlinkSync(target)
    throw error
  } finally {
    source.close()
  }
}

if (require.main === module) {
  backupDatabase(process.argv[2]).catch(error => {
    console.error('Backup failed:', error.code || error.message)
    process.exitCode = 1
  })
}

module.exports = { backupDatabase }
