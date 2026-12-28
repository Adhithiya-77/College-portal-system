const { describe, it, before, beforeEach, after } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const jwt = require('jsonwebtoken')

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-leave-'))
Object.assign(process.env, {
  NODE_ENV: 'test', DB_PATH: path.join(temp, 'leave.db'), BCRYPT_ROUNDS: '4',
  JWT_SECRET: 'isolated-leave-test-secret-1234567890',
  ADMIN_ID: 'admin', ADMIN_PASSWORD: 'TestAdmin@123',
})
const env = require('../src/config/env')
const { initializeDatabase } = require('../src/db/init')
const { closeDb } = require('../src/db/connection')
const { createApp } = require('../src/app')

let db, server, url, sequence = 0
const date = '2024-02-29'
const form = { leaveType: 'Medical Leave', startDate: '2024-02-28', endDate: '2024-03-01', reason: 'Recovery' }

async function request(user, method, route, data) {
  const token = jwt.sign({ sub: user }, process.env.JWT_SECRET, { expiresIn: '5m' })
  const res = await fetch(url + '/api' + route, {
    method, headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  return { status: res.status, body: await res.json() }
}

async function api(user, method, route, data, expected = 200) {
  const { status, body } = await request(user, method, route, data)
  assert.equal(status, expected, route + ' ' + JSON.stringify(body))
  return body
}

const get = (user, path, expected) => api(user, 'GET', '/leave/' + path, undefined, expected)
const apply = (user, fields, expected = 201) => api(user, 'POST', '/leave', { ...form, ...fields }, expected)
const act = (user, id, action, fields = {}, expected) => api(user, 'PATCH', '/leave/' + id + '/' + action, fields, expected)
const notes = user => api(user, 'GET', '/notifications')
const roster = 'attendance?date=' + date

describe('Leave management', () => {
  before(async () => {
    server = createApp().listen(0, '127.0.0.1')
    await new Promise(resolve => server.once('listening', resolve))
    url = 'http://127.0.0.1:' + server.address().port
  })
  beforeEach(async () => {
    closeDb()
    env.dbPath = path.join(temp, ++sequence + '.db')
    db = (await initializeDatabase()).db
    db.exec(`INSERT INTO departments (id, code, name, hod_id, created_at, updated_at)
      VALUES ('d','CS','Computing',NULL,'',''), ('other','EE','Electrical',NULL,'','')`)
    function person(id, role, dept = 'd') {
      db.prepare(`INSERT INTO users (id,login_id,password_hash,role,name,email,phone,department_id,created_at,updated_at)
        VALUES (?,?,'!',?,?,'','',?,'','')`).run(id, id, role, id, dept)
      if (role === 'teacher') db.prepare("INSERT INTO teachers VALUES (?,?,'Professor')").run(id, id)
    }
    person('head', 'hod')
    person('outside', 'hod', 'other')
    db.exec("UPDATE departments SET hod_id='head' WHERE id='d'; UPDATE departments SET hod_id='outside' WHERE id='other';")
    for (const id of ['advisor','co','free','another']) person(id, 'teacher')
    person('alice', 'student')
    person('bob', 'student')
    db.exec(`INSERT INTO classes (id,name,department_id,year,section,advisor_id,co_advisor_id,created_at,updated_at)
      VALUES ('c','CS A','d','1','A','advisor','co','',''), ('b','CS B','d','1','B','another','co','','');
      INSERT INTO students VALUES ('alice','alice','1','A','c'), ('bob','bob','1','B',NULL);`)
  })
  after(() => {
    server.close()
    closeDb()
    fs.rmSync(temp, { recursive: true, force: true })
  })

  it('files inclusive calendar dates, limits personal history and targets both advisors', async () => {
    const { id, status } = await apply('alice')
    assert.equal(status, 'pending')
    const [item] = await get('alice', 'mine')
    assert.equal(item.id, id)
    assert.equal(item.days, 3)
    assert.equal(item.className, 'CS A')
    assert.equal(item.departmentName, 'Computing')
    assert.equal(item.role, 'student')
    assert.deepEqual(await get('bob', 'mine'), [])
    assert.deepEqual(await get('alice', 'summary'), { total: 1, pending: 1, approved: 0, rejected: 0, withdrawn: 0 })
    for (const who of ['advisor', 'co']) assert.equal((await notes(who))[0].relatedEntityId, id)
    for (const who of ['head', 'another', 'free', 'a1']) assert.deepEqual(await notes(who), [])
  })

  for (const reviewer of ['advisor', 'co']) {
    it(reviewer + ' can independently approve and the decision is final', async () => {
      const { id } = await apply('alice')
      await act(reviewer, id, 'approve', { remarks: 'Confirmed' })
      const [row] = await get('alice', 'mine')
      assert.equal(row.reviewedBy, reviewer)
      assert.ok(Date.parse(row.reviewedAt))
      assert.equal(row.reviewRemarks, 'Confirmed')
      assert.equal((await notes('alice'))[0].title, 'Leave request approved')
      await act(reviewer, id, 'approve', {}, 409)
      await act('alice', id, 'withdraw', {}, 409)
      await apply('alice', { startDate: form.endDate }, 409)
      assert.deepEqual(await get(reviewer, 'requests?status=pending'), [])
      assert.equal((await get(reviewer, 'requests'))[0].status, 'approved')
    })
  }

  it('supports multiple advisor classes, fallback enrollment and read-only department and college views', async () => {
    const { id } = await apply('alice')
    await apply('bob')
    assert.equal((await get('co', 'requests')).length, 2)
    assert.equal((await get('advisor', 'requests'))[0].id, id)
    assert.equal((await get('another', 'requests')).length, 1)
    for (const who of ['free','another','alice','head','outside','a1']) await act(who, id, 'approve', {}, 403)
    for (const who of ['free','alice']) {
      await get(who, 'requests', 403)
      await get(who, 'summary?scope=requests', 403)
    }
    await get('advisor', 'overview', 403)
    assert.deepEqual(await get('outside', 'overview'), [])
    assert.equal((await get('head', 'overview')).length, 2)
    assert.equal((await get('a1', 'summary')).total, 2)
  })

  it('routes personal teacher leave only to the assigned department head', async () => {
    const { id } = await apply('advisor', { leaveType: 'Personal Leave' })
    for (const who of ['advisor','outside','a1','co']) await act(who, id, 'approve', {}, 403)
    assert.deepEqual(await get('outside', 'requests'), [])
    assert.equal((await get('head', 'requests'))[0].id, id)
    assert.equal((await notes('head'))[0].relatedEntityId, id)
    await act('head', id, 'approve')
    assert.equal((await get('advisor', 'mine'))[0].reviewedBy, 'head')
    assert.equal((await get('a1', 'overview'))[0].status, 'approved')
  })

  it('routes HOD leave only to admins and never allows self-review', async () => {
    const { id } = await apply('head', { leaveType: 'Emergency Leave' })
    await act('head', id, 'approve', {}, 403)
    await act('outside', id, 'reject', { remarks: 'No' }, 403)
    assert.equal((await get('a1', 'requests'))[0].id, id)
    assert.equal((await notes('a1'))[0].relatedEntityId, id)
    await act('a1', id, 'approve')
    assert.equal((await get('head', 'mine'))[0].reviewedBy, 'a1')
    await apply('a1', {}, 403)
  })

  it('rejects invalid dates, missing fields, unsupported types and identity or decision injection', async () => {
    for (const fields of [
      { startDate: '2024-02-30' }, { endDate: '2024-02-27' }, { startDate: '' }, { endDate: 'not-a-date' },
      { reason: ' ' }, { leaveType: 'Holiday' }, { applicantId: 'bob' }, { role: 'hod' }, { status: 'approved' },
    ]) await apply('alice', fields, 400)
    await api('alice', 'POST', '/leave', {}, 400)
    const { id } = await apply('alice')
    await act('co', id, 'approve', { reviewedBy: 'advisor' }, 400)
    await get('alice', 'mine?applicantId=bob', 400)
    await get('advisor', 'attendance?date=2023-02-29&classId=c', 400)
  })

  it('serializes overlapping submissions, including one shared boundary day', async () => {
    const results = await Promise.all([form, { ...form, startDate: form.endDate }].map(data =>
      request('alice', 'POST', '/leave', data)))
    assert.deepEqual(results.map(r => r.status).sort(), [201, 409])
    await apply('alice', { startDate: '2024-02-01', endDate: '2024-03-10' }, 409)
    await apply('alice', { startDate: '2024-03-02', endDate: '2024-03-02' })
    assert.equal((await get('alice', 'mine'))[0].days, 1)
  })

  it('accepts exactly one conflicting decision and notifies the applicant once', async () => {
    const { id } = await apply('alice')
    const results = await Promise.all([
      request('advisor', 'PATCH', '/leave/' + id + '/approve', {}),
      request('co', 'PATCH', '/leave/' + id + '/reject', { remarks: 'Conflict' }),
    ])
    assert.deepEqual(results.map(r => r.status).sort(), [200, 409])
    const [row] = await get('alice', 'mine')
    assert.equal(row.reviewedBy, row.status === 'approved' ? 'advisor' : 'co')
    assert.equal((await notes('alice')).length, 1)
  })

  it('only allows owner withdrawal, notifies reviewers and frees dates for reapplication', async () => {
    const { id } = await apply('alice')
    await act('bob', id, 'withdraw', {}, 403)
    await act('alice', id, 'withdraw')
    await act('advisor', id, 'approve', {}, 409)
    assert.equal((await get('alice', 'mine'))[0].reviewedAt, null)
    for (const who of ['advisor','co']) assert.ok((await notes(who)).some(n => n.title.includes('withdrawn')))
    await apply('alice')
  })

  it('requires a rejection reason and excludes pending, rejected and withdrawn requests from attendance', async () => {
    const { id } = await apply('alice')
    const check = async () => assert.deepEqual(await get('advisor', roster + '&classId=c'), [])
    await check()
    for (const body of [{}, { remarks: '  ' }]) await act('co', id, 'reject', body, 400)
    await act('co', id, 'reject', { remarks: 'Please correct the dates' })
    assert.equal((await get('alice', 'mine'))[0].reviewRemarks, 'Please correct the dates')
    assert.equal((await notes('alice'))[0].title, 'Leave request rejected')
    await act('alice', id, 'withdraw', {}, 409)
    await check()
    const second = await apply('alice')
    await act('alice', second.id, 'withdraw')
    await check()
  })

  it('limits attendance indicators to the correct roster and inclusive date, with no reason disclosure', async () => {
    for (const [user, reviewer] of [['alice','advisor'], ['co','head'], ['head','a1']]) {
      const { id } = await apply(user, { leaveType: 'On Duty (OD)' })
      await act(reviewer, id, 'approve')
    }
    for (const [marker, path, userId] of [['co','&classId=c','alice'], ['head','','co'], ['a1','','head']]) {
      for (const day of [form.startDate, date, form.endDate]) {
        assert.deepEqual(await get(marker, 'attendance?date=' + day + path), [{ userId, indicator: 'On Duty' }])
      }
      assert.deepEqual(await get(marker, 'attendance?date=2024-03-02' + path), [])
    }
    await get('free', roster + '&classId=c', 403)
    await get('advisor', roster + '&classId=b', 403)
    await get('alice', roster, 403)
    assert.deepEqual(await get('outside', roster), [])
    await api('advisor', 'POST', '/attendance/students', {
      date, classId: 'c', records: [{ studentId: 'alice', status: 'absent' }],
    }, 201)
    db.exec("UPDATE users SET department_id = 'other' WHERE id = 'advisor'")
    await get('advisor', roster + '&classId=c', 403)
    await get('advisor', 'requests', 403)
    assert.deepEqual(await api('advisor', 'GET', '/attendance/students'), [])
    await api('advisor', 'GET', '/attendance/reports/summary?type=students&classId=c', undefined, 403)
  })

  it('blocks stale default marks on every roster and accepts a deliberate attendance choice', async () => {
    for (const [user, marker, type] of [['alice','advisor','students'], ['co','head','teachers'], ['head','a1','hods']]) {
      const route = '/attendance/' + type
      const record = { [type.slice(0,-1) + 'Id']: user, status: 'present', automatic: true }
      const payload = { date, classId: 'c', records: [record] }
      await act(marker, (await apply(user)).id, 'approve')
      await api(marker, 'POST', route, payload, 409)
      assert.deepEqual(await api(user, 'GET', route), [])
      record.automatic = false
      await api(marker, 'POST', route, payload, 201)
      assert.equal((await api(user, 'GET', route))[0].indicator, 'Approved Leave')
    }
  })

  it('preserves existing marks and percentages, counts leave and OD separately, and creates no future rows', async () => {
    for (const [user, marker, type] of [['alice','advisor','students'], ['advisor','head','teachers'], ['head','a1','hods']]) {
      const route = '/attendance/' + type
      const record = { [type.slice(0,-1) + 'Id']: user }
      for (const [day, status] of [[date, 'absent'], ['2024-03-02', 'present']]) {
        await api(marker, 'POST', route, { date: day, classId: 'c', records: [{ ...record, status }] }, 201)
      }
      const before = await api(user, 'GET', route)
      for (const fields of [{}, { startDate: '2024-03-02', endDate: '2099-06-01', leaveType: 'On Duty (OD)' }]) {
        await act(marker, (await apply(user, fields)).id, 'approve')
      }
      const after = await api(user, 'GET', route)
      assert.deepEqual(after.map(r => ({ ...r, indicator: null })), before)
      assert.deepEqual(after.map(r => r.indicator), ['On Duty', 'Approved Leave'])
      const { totals, items } = await api(user, 'GET', '/attendance/reports/summary?type=' + type)
      assert.deepEqual(totals, { workingDays: 2, presentDays: 1, absentDays: 1, approvedLeaveDays: 1, onDutyDays: 1, percentage: 50 })
      assert.equal(items[0].onDutyDays, 1)
    }
  })

  it('moves pending reviews with the roster and retains original filing details after a transfer', async () => {
    const student = await apply('alice')
    const teacher = await apply('free')
    db.exec(`UPDATE students SET class_id = 'b', section = 'B' WHERE user_id = 'alice';
      UPDATE users SET department_id = 'other' WHERE id = 'free'`)
    assert.deepEqual(await get('advisor', 'requests'), [])
    assert.deepEqual(await get('head', 'requests'), [])
    await act('advisor', student.id, 'approve', {}, 403)
    await act('head', teacher.id, 'approve', {}, 403)
    assert.equal((await get('another', 'requests'))[0].classId, 'b')
    assert.equal((await get('outside', 'requests'))[0].departmentId, 'other')
    await act('another', student.id, 'approve')
    await act('outside', teacher.id, 'approve')
    assert.equal((await get('another', 'requests'))[0].status, 'approved')
    assert.equal((await get('outside', 'requests'))[0].status, 'approved')
    assert.deepEqual(await get('advisor', 'requests'), [])
    assert.deepEqual(await get('head', 'requests'), [])
    assert.equal((await get('alice', 'mine'))[0].className, 'CS A')
    assert.equal((await get('free', 'mine'))[0].departmentName, 'Computing')
    assert.deepEqual(await get('advisor', roster + '&classId=c'), [])
    assert.deepEqual(await get('another', roster + '&classId=b'), [{ userId: 'alice', indicator: 'Approved Leave' }])
  })

  it('respects changed reviewer assignments and retains snapshots through class archival and migration', async () => {
    const { id } = await apply('alice', { leaveType: 'Other' })
    db.exec("UPDATE classes SET advisor_id = 'free', name = 'Renamed' WHERE id = 'c'")
    await act('advisor', id, 'approve', {}, 403)
    await act('free', id, 'approve')
    const result = await api('head', 'DELETE', '/classes/c')
    assert.equal(result.archived, true)
    db.exec("UPDATE users SET department_id = 'other' WHERE id = 'alice'")
    await initializeDatabase()
    const [row] = await get('alice', 'mine')
    assert.equal(row.className, 'CS A')
    assert.equal(row.departmentId, 'd')
    assert.equal(row.reviewedBy, 'free')
    assert.deepEqual(db.pragma('foreign_key_check'), [])
  })

  it('rolls back requests without a reviewer and decisions if notification persistence fails', async () => {
    db.exec("UPDATE departments SET hod_id = NULL WHERE id = 'd'")
    await apply('advisor', {}, 409)
    assert.deepEqual(await get('advisor', 'mine'), [])
    const { id } = await apply('alice')
    db.exec("CREATE TRIGGER fail_notice BEFORE INSERT ON notifications BEGIN SELECT RAISE(ABORT, 'test'); END")
    await act('advisor', id, 'approve', {}, 500)
    assert.equal((await get('alice', 'mine'))[0].status, 'pending')
  })
})
