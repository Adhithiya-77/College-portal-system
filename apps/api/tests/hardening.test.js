const { describe, it, before, beforeEach, after } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-hardening-'))
Object.assign(process.env, {
  NODE_ENV: 'test', DB_PATH: path.join(temp, 'test.db'), BCRYPT_ROUNDS: '4',
  JWT_SECRET: 'isolated-hardening-test-secret-at-least-32-characters',
  ADMIN_ID: 'ADMIN-TEST', ADMIN_PASSWORD: 'AdminTestPassword@123',
  CORS_ORIGIN: 'http://localhost:5173', COOKIE_SECURE: 'false', SERVE_FRONTEND: 'false', TRUST_PROXY: '',
})
const Database = require('better-sqlite3')
const bcrypt = require('bcrypt')
const jwt = require('jsonwebtoken')
const { initializeDatabase } = require('../src/db/init')
const { getDb, closeDb } = require('../src/db/connection')
const { applySchema } = require('../src/db/schema')
const { createApp } = require('../src/app')
const { validateStrongPassword } = require('../src/utils/passwordPolicy')
const { backupDatabase } = require('../src/db/backup')

let server, base, admin, teacher
const password = 'PersonalTest@123'
async function request(method, route, { token, body, headers = {} } = {}) {
  const res = await fetch(base + route, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  })
  return { status: res.status, data: await res.json(), headers: res.headers }
}
async function login(id, pass = password) {
  const result = await request('POST', '/api/auth/login', { body: { loginId: id, password: pass } })
  assert.equal(result.status, 200)
  return result.data.token
}

describe('Production hardening regressions', () => {
  before(async () => {
    await initializeDatabase()
    server = createApp().listen(0)
    await new Promise(resolve => server.once('listening', resolve))
    base = `http://127.0.0.1:${server.address().port}`
  })
  beforeEach(async () => {
    closeDb()
    for (const name of ['test.db', 'test.db-wal', 'test.db-shm']) fs.rmSync(path.join(temp, name), { force: true })
    await initializeDatabase()
    const db = getDb()
    db.prepare("INSERT INTO departments (id,code,name,created_at,updated_at) VALUES ('d1','TEST','Test','2026-01-01','2026-01-01')").run()
    db.prepare(`INSERT INTO users (id,login_id,password_hash,role,name,email,phone,department_id,created_at,updated_at)
      VALUES ('t1','FAC-TEST',?,'teacher','Test Teacher','teacher@example.invalid','9000000000','d1','2026-01-01','2026-01-01')`)
      .run(await bcrypt.hash(password, 4))
    db.prepare("INSERT INTO teachers VALUES ('t1','FAC-TEST','Teacher')").run()
    admin = await login('ADMIN-TEST', process.env.ADMIN_PASSWORD)
    teacher = await login('FAC-TEST')
  })
  after(async () => {
    await new Promise(resolve => server.close(resolve))
    closeDb()
    fs.rmSync(temp, { recursive: true, force: true })
  })

  it('revokes every previous session on password reset and consumes the reset token once', async () => {
    const other = await login('FAC-TEST')
    const issued = await request('POST', '/api/admin/users/t1/reset-token', { token: admin })
    assert.equal(issued.status, 200)
    const body = { token: issued.data.resetToken, password: 'ResetPersonal@123', confirmPassword: 'ResetPersonal@123' }
    assert.equal((await request('POST', '/api/auth/reset-password', { body })).status, 200)
    for (const token of [teacher, other]) assert.equal((await request('GET', '/api/auth/me', { token })).status, 401)
    assert.equal((await request('POST', '/api/auth/reset-password', { body })).status, 400)
    assert.equal((await request('GET', '/api/bootstrap', { token: await login('FAC-TEST', body.password) })).status, 200)
  })

  it('revokes other sessions and outstanding reset tokens when changing a password', async () => {
    const other = await login('FAC-TEST')
    const issued = await request('POST', '/api/admin/users/t1/reset-token', { token: admin })
    const changed = await request('POST', '/api/auth/change-password', {
      token: teacher, body: { currentPassword: password, newPassword: 'ChangedPersonal@123' },
    })
    assert.equal(changed.status, 200)
    for (const token of [teacher, other]) assert.equal((await request('GET', '/api/auth/me', { token })).status, 401)
    assert.equal((await request('GET', '/api/bootstrap', { token: changed.data.token })).status, 200)
    assert.equal((await request('POST', '/api/auth/reset-password', { body: {
      token: issued.data.resetToken, password: 'AnotherPersonal@123', confirmPassword: 'AnotherPersonal@123',
    } })).status, 400)
  })

  it('does not revive old sessions after deactivation and reactivation', async () => {
    for (const active of [false, true]) {
      assert.equal((await request('PATCH', '/api/users/t1', { token: admin, body: { active } })).status, 200)
      assert.notEqual((await request('GET', '/api/auth/me', { token: teacher })).status, 200)
    }
    assert.equal((await request('GET', '/api/auth/me', { token: await login('FAC-TEST') })).status, 200)
  })

  it('denies every protected resource family before the mandatory staff password change', async () => {
    getDb().prepare('UPDATE users SET must_change_password=1 WHERE id=?').run('t1')
    for (const route of ['bootstrap','dashboard/stats','students','teachers','hods','users','admins/a1','departments',
      'classes','attendance/students','leave/mine','academics/my-subjects','announcements','clubs','events','notifications','admin/stats','audit-logs']) {
      assert.equal((await request('GET', '/api/' + route, { token: teacher })).status, 403, route)
    }
    assert.equal((await request('GET', '/api/auth/me', { token: teacher })).status, 200)
  })

  it('blocks a transferred teacher from a former advisor class roster', async () => {
    const db = getDb()
    db.prepare("INSERT INTO classes (id,name,department_id,year,section,advisor_id,created_at,updated_at) VALUES ('c1','Test','d1','1','A','t1','2026-01-01','2026-01-01')").run()
    assert.equal((await request('GET', '/api/classes/c1/students', { token: teacher })).status, 200)
    db.prepare("INSERT INTO departments (id,code,name,created_at,updated_at) VALUES ('d2','OTHER','Other','2026-01-01','2026-01-01')").run()
    db.prepare("UPDATE users SET department_id='d2' WHERE id='t1'").run()
    assert.equal((await request('GET', '/api/classes/c1/students', { token: teacher })).status, 403)
  })

  it('rejects bcrypt truncation for ASCII and multibyte passwords', () => {
    for (const value of ['Aa1!' + 'x'.repeat(69), 'Aa1!' + 'é'.repeat(35)]) {
      assert.throws(() => validateStrongPassword(value), /72 UTF-8 bytes/)
    }
    assert.doesNotThrow(() => validateStrongPassword('Aa1!' + 'x'.repeat(68)))
  })

  it('rejects disallowed origins, cross-site forms and malformed JSON without reflecting secrets', async () => {
    const blocked = await request('GET', '/api/health', { headers: { Origin: 'https://untrusted.invalid' } })
    assert.equal(blocked.status, 403)
    assert.equal((await request('POST', '/api/auth/logout', { headers: { 'Sec-Fetch-Site': 'cross-site' } })).status, 403)
    const malformed = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"secret":' })
    assert.equal(malformed.status, 400)
    assert.deepEqual(await malformed.json(), { message: 'Invalid JSON request body.' })
    const unknown = await request('GET', '/api/unknown?token=private-value', { token: admin })
    assert.equal(unknown.status, 404)
    assert.ok(!JSON.stringify(unknown.data).includes('private-value'))
  })

  it('rejects expired tokens and tokens using an unapproved signing algorithm', async () => {
    for (const options of [{ expiresIn: -1 }, { algorithm: 'HS384', expiresIn: '1h' }]) {
      const token = jwt.sign({ sub: 't1', role: 'teacher', ver: 0 }, process.env.JWT_SECRET, options)
      assert.equal((await request('GET', '/api/auth/me', { token })).status, 401)
    }
  })

  it('migrates legacy columns before indexes and preserves credentials on repeated initialization', async () => {
    const legacy = new Database(':memory:')
    try {
      legacy.pragma('foreign_keys=ON')
      legacy.exec(`CREATE TABLE users (id TEXT PRIMARY KEY,login_id TEXT UNIQUE,password_hash TEXT,role TEXT,
        name TEXT,email TEXT,phone TEXT,department_id TEXT,designation TEXT,active INTEGER,created_at TEXT,updated_at TEXT);
        CREATE TABLE students (user_id TEXT PRIMARY KEY,register_no TEXT UNIQUE,year TEXT,section TEXT);`)
      applySchema(legacy)
      applySchema(legacy)
      assert.ok(legacy.pragma('table_info(students)').some(c => c.name === 'class_id'))
      assert.ok(legacy.pragma('table_info(users)').some(c => c.name === 'session_version'))
      assert.equal(legacy.pragma('integrity_check', { simple: true }), 'ok')
      assert.deepEqual(legacy.pragma('foreign_key_check'), [])
    } finally { legacy.close() }
    const original = getDb().prepare('SELECT password_hash FROM users WHERE id=?').get('a1').password_hash
    await initializeDatabase()
    await initializeDatabase()
    assert.equal(getDb().prepare('SELECT password_hash FROM users WHERE id=?').get('a1').password_hash, original)
  })

  it('retains attendance history and rejects invalid department HOD references', () => {
    const db = getDb()
    db.prepare("INSERT INTO teacher_attendance (id,department_id,user_id,attendance_date,status,marked_by,created_at,updated_at) VALUES ('ta1','d1','t1','2026-01-01','present','a1','2026-01-01','2026-01-01')").run()
    assert.throws(() => db.prepare("DELETE FROM users WHERE id='t1'").run(), /Attendance history/)
    assert.throws(() => db.prepare("UPDATE departments SET hod_id='missing' WHERE id='d1'").run(), /Invalid department HOD/)
    assert.throws(() => db.prepare("UPDATE departments SET hod_id='t1' WHERE id='d1'").run(), /Invalid department HOD/)
    assert.deepEqual(db.pragma('foreign_key_check'), [])
    assert.equal(db.pragma('integrity_check', { simple: true }), 'ok')
  })

  it('backs up committed WAL data, refuses overwrite and restores to an independent database', async () => {
    const target = path.join(temp, 'verified-backup.db')
    await backupDatabase(target)
    await assert.rejects(backupDatabase(target), { code: 'EEXIST' })
    const restored = new Database(target)
    try {
      assert.equal(restored.prepare('SELECT COUNT(*) AS count FROM users').get().count, 2)
      applySchema(restored)
      assert.deepEqual(restored.pragma('foreign_key_check'), [])
      assert.equal(restored.pragma('integrity_check', { simple: true }), 'ok')
    } finally { restored.close() }
  })
})
