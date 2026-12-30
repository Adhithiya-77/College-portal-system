const bcrypt = require('bcrypt')
const env = require('../config/env')
const { getDb } = require('./connection')
const { applySchema } = require('./schema')
const { nowIso, today } = require('../utils/dates')
const { recordAudit } = require('../utils/audit')

async function ensureAdminAccount(db) {
  const existingByLogin = db
    .prepare('SELECT id, role, name FROM users WHERE login_id = ?')
    .get(env.admin.adminId)

  if (existingByLogin) {
    if (existingByLogin.role !== 'admin') {
      throw new Error(`Configured ADMIN_ID "${env.admin.adminId}" is already used by a non-admin user.`)
    }
    return { created: false, admin: existingByLogin }
  }

  const existingAnyAdmin = db.prepare("SELECT id, name FROM users WHERE role = 'admin' LIMIT 1").get()
  if (existingAnyAdmin) {
    return { created: false, admin: existingAnyAdmin }
  }

  const hash = await bcrypt.hash(env.admin.password, env.bcryptRounds)
  return db.transaction(() => {
    // Another function instance may have initialized the database during hashing.
    const current = db.prepare("SELECT id, name FROM users WHERE role = 'admin' LIMIT 1").get()
    if (current) return { created: false, admin: current }

    const now = nowIso()
    const adminId = 'a1'

    db.prepare(`
      INSERT INTO users (id, login_id, password_hash, role, name, email, phone, department_id, designation, active, created_at, updated_at)
      VALUES (?, ?, ?, 'admin', ?, ?, ?, NULL, ?, 1, ?, ?)
    `).run(
      adminId,
      env.admin.adminId,
      hash,
      env.admin.name,
      env.admin.email,
      env.admin.phone,
      env.admin.designation,
      today(),
      now,
    )

    recordAudit(db, {
      actor: { id: adminId, name: env.admin.name, role: 'admin' },
      action: 'INIT_ADMIN',
      entityType: 'user',
      entityId: adminId,
      summary: `Initial administrator account (${env.admin.adminId}) initialized from environment`,
    })

    return { created: true, admin: { id: adminId, name: env.admin.name } }
  }).immediate()
}

async function initializeDatabase() {
  const db = getDb()
  applySchema(db)

  // Clean up expired revoked tokens on boot
  db.prepare('DELETE FROM revoked_tokens WHERE expires_at < ?').run(Math.floor(Date.now() / 1000))

  const { admin, created } = await ensureAdminAccount(db)

  return { db, adminCreated: created }
}

if (require.main === module) {
  initializeDatabase()
    .then(({ adminCreated }) => {
      console.log(`Database initialized successfully. Admin created: ${adminCreated}`)
      process.exit(0)
    })
    .catch((err) => {
      console.error('Database initialization failed:', err)
      process.exit(1)
    })
}

module.exports = { initializeDatabase, ensureAdminAccount }
