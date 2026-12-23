const fs = require('fs')
const path = require('path')
const env = require('../config/env')
const { getDb, closeDb } = require('./connection')
const { applySchema } = require('./schema')
const { ensureAdminAccount } = require('./init')
const { seedDemoDatabase } = require('./seed')

function backupDatabaseFile() {
  if (!fs.existsSync(env.dbPath)) return null
  const backupDir = path.join(path.dirname(env.dbPath), 'backups')
  fs.mkdirSync(backupDir, { recursive: true })
  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  const backupPath = path.join(backupDir, `campusconnect-backup-${stamp}.db`)
  fs.copyFileSync(env.dbPath, backupPath)
  return backupPath
}

async function resetAndSeedRealistic() {
  const backupPath = backupDatabaseFile()
  const db = getDb()
  applySchema(db)

  const { admin } = await ensureAdminAccount(db)

  // Clear non-admin demo records in dependency order while preserving Admin & schema
  const clearNonAdmin = db.transaction(() => {
    db.prepare('DELETE FROM notification_deletions').run()
    db.prepare('DELETE FROM notification_reads').run()
    db.prepare('DELETE FROM notifications').run()
    db.prepare('DELETE FROM event_registrations').run()
    db.prepare('DELETE FROM events').run()
    db.prepare('DELETE FROM club_members').run()
    db.prepare('DELETE FROM clubs').run()
    db.prepare('DELETE FROM announcements').run()
    db.prepare('DELETE FROM student_attendance').run()
    db.prepare('DELETE FROM teacher_attendance').run()
    db.prepare('DELETE FROM hod_attendance').run()
    db.prepare('DELETE FROM account_tokens').run()
    db.prepare('DELETE FROM revoked_tokens').run()
    db.prepare('DELETE FROM audit_logs').run()
    db.prepare('DELETE FROM students').run()
    db.prepare('DELETE FROM teachers').run()
    db.prepare('DELETE FROM classes').run()
    db.prepare("DELETE FROM users WHERE role != 'admin'").run()
    db.prepare('DELETE FROM departments').run()
    db.prepare('DELETE FROM id_sequences').run()
  })
  clearNonAdmin()

  const result = await seedDemoDatabase(db, admin.id, admin.name)
  closeDb()
  return { backupPath, ...result }
}

if (require.main === module) {
  resetAndSeedRealistic()
    .then((res) => {
      console.log('Realistic dataset initialized:', JSON.stringify(res, null, 2))
      process.exit(0)
    })
    .catch((err) => {
      console.error('Failed to initialize realistic dataset:', err)
      process.exit(1)
    })
}

module.exports = { resetAndSeedRealistic, backupDatabaseFile }
