const { describe, it, before, after } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const jwt = require('jsonwebtoken')

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-academics-'))
Object.assign(process.env, {
  NODE_ENV: 'test', DB_PATH: path.join(temp, 'academic.db'), BCRYPT_ROUNDS: '4',
  JWT_SECRET: 'isolated-academic-test-secret-1234567890',
  ADMIN_ID: 'admin', ADMIN_PASSWORD: 'TestAdmin@123',
})
const { initializeDatabase } = require('../src/db/init')
const { closeDb } = require('../src/db/connection')
const { createApp } = require('../src/app')

let db, server, url
const year = (n) => ({
  name: n + '-' + (n + 1), startDate: n + '-06-01', endDate: (n + 1) + '-05-31',
  firstStart: n + '-06-02', firstEnd: n + '-12-15',
  secondStart: (n + 1) + '-01-01', secondEnd: (n + 1) + '-05-30',
})
const subject = { code: 'CS101', name: 'Computing', type: 'Theory', credits: 3.5 }

async function api(user, method, route, data, expected = 200) {
  const token = jwt.sign({ sub: user }, process.env.JWT_SECRET, { expiresIn: '5m' })
  const response = await fetch(url + (route.startsWith('/api/') ? route : '/api/academics' + route), {
    method, headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  const result = await response.json()
  assert.equal(response.status, expected, route + ' ' + JSON.stringify(result))
  return result
}
const admin = (method, route, data, status) => api('a1', method, route, data, status)
const hod = (method, route, data, status) => api('h', method, route, data, status)
const overview = () => admin('GET', '/overview')
const preview = data => admin('POST', '/progression/preview', data)
const confirm = (data, status) => admin('POST', '/progression/confirm', data, status)
const my = user => api(user, 'GET', '/me')
const teaching = user => api(user, 'GET', '/my-subjects')
const catalogue = () => hod('GET', '/subjects')

function fixtures() {
  for (const dep of ['d','other','empty']) {
    db.prepare("INSERT INTO departments (id,code,name,created_at,updated_at) VALUES (?,?,?,'','')").run(dep,dep,dep)
  }
  function person(id, role, dep = 'd') {
    db.prepare(`INSERT INTO users (id,login_id,password_hash,role,name,email,phone,department_id,created_at,updated_at)
      VALUES (?,?,'!',?,?,'','',?,'','')`).run(id,id,role,id,dep)
    if (role === 'teacher') db.prepare("INSERT INTO teachers VALUES (?,?,'Professor')").run(id,id)
  }
  person('h','hod')
  person('h2','hod','other')
  for (const id of ['t','t2','inactive','outside']) person(id,'teacher',id === 'outside' ? 'other' : 'd')
  db.exec("UPDATE users SET active=0 WHERE id='inactive'")
  for (const section of ['A','B','C']) {
    for (let y=1; y<=4; y++) {
      const id = section + y
      db.prepare(`INSERT INTO classes (id,name,department_id,year,section,advisor_id,co_advisor_id,created_at,updated_at)
        VALUES (?,?,'d',?,?,'t','t2','','')`).run(id,id,String(y),section)
      if (section !== 'A' && y > 1) continue
      person(id,'student')
      db.prepare('INSERT INTO students (user_id,register_no,year,section,class_id) VALUES (?,?,?,?,?)')
        .run(id,id,String(y),section,id)
    }
  }
  db.exec(`INSERT INTO student_attendance VALUES ('att','A1','d','A1','2026-09-10','present','t','advisor','','')`)
}

describe('Academic management', () => {
  let first, second, subjectId, offeringId, assignmentId
  before(async () => {
    db = (await initializeDatabase()).db
    server = createApp().listen(0,'127.0.0.1')
    await new Promise(resolve => server.once('listening',resolve))
    url = 'http://127.0.0.1:' + server.address().port
  })
  after(() => {
    server.close()
    closeDb()
    fs.rmSync(temp, { recursive: true, force: true })
  })

  it('starts empty and leaves legacy data unallocated until activation', async () => {
    assert.deepEqual((await overview()).years, [])
    fixtures()
    await initializeDatabase()
    assert.equal((await my('A1')).current, null)
    assert.deepEqual((await teaching('t')).offerings, [])
    assert.deepEqual((await overview()).records, [])
  })

  it('validates exactly two ordered ranges, real dates and non-overlapping years', async () => {
    for (const patch of [{firstEnd:'2027-01-01'}, {secondEnd:'2027-06-01'}, {firstStart:'2026-02-30'},
      {secondStart:undefined}, {thirdStart:'2027-04-01'}]) {
      await admin('POST','/years',{ ...year(2026), ...patch },400)
    }
    first = (await admin('POST','/years',year(2026),201)).id
    second = (await admin('POST','/years',year(2027),201)).id
    await admin('PUT','/years/' + first, { ...year(2026), firstStart:'2026-06-03' })
    await admin('POST','/years',year(2026),409)
    await admin('POST','/years/'+first+'/activate',{ term:3, confirmed:true },400)
    await hod('GET','/overview',undefined,403)
    await admin('POST','/years/'+first+'/activate',{ term:1, confirmed:true })
    const info = await overview()
    assert.deepEqual(info.semesters.map(r => r.semester),[1,3,5,7])
    assert.deepEqual(info.semesters.map(r => r.count),[3,1,1,1])
    assert.equal(info.records.length,6)
    assert.deepEqual((await my('A1')).subjects,[])
  })

  it('reports each reversed, overlapping or out-of-year date on the correct field without changing the year', async () => {
    const { calendarErrors } = await import('../../frontend/src/utils/academicCalendar.js')
    const before = await overview()
    for (const [patch, field] of [
      [{ endDate:'2026-05-31' }, 'endDate'],
      [{ endDate:'2026-06-01' }, 'endDate'],
      [{ firstStart:'2026-05-31' }, 'firstStart'],
      [{ firstStart:'2027-06-01' }, 'firstStart'],
      [{ firstEnd:'2026-06-01' }, 'firstEnd'],
      [{ firstEnd:'2027-06-01' }, 'firstEnd'],
      [{ secondStart:'2026-12-15' }, 'secondStart'],
      [{ secondStart:'2026-12-14' }, 'secondStart'],
      [{ secondStart:'2026-05-31' }, 'secondStart'],
      [{ secondEnd:'2026-12-31' }, 'secondEnd'],
      [{ secondEnd:'2027-06-01' }, 'secondEnd'],
    ]) {
      const values = { ...year(2026), ...patch }
      const result = await admin('PUT','/years/' + first,values,400)
      const issue = result.errors.find(e => e.path[0] === field)
      assert.ok(issue, JSON.stringify(patch))
      assert.equal(calendarErrors(values)[field], issue.message)
    }
    assert.deepEqual(await overview(),before)
  })

  it('updates date bounds without mutating inputs and splits inclusive ranges across leap days', async () => {
    const { dateBounds, splitTerms, calendarErrors } = await import('../../frontend/src/utils/academicCalendar.js')
    const values = Object.freeze(year(2026))
    const bounds = dateBounds(values)
    assert.equal(bounds.startDate.max,values.firstStart)
    assert.equal(bounds.endDate.min,values.secondEnd)
    assert.deepEqual(bounds.firstStart,{ min:values.startDate,max:values.firstEnd })
    assert.deepEqual(bounds.firstEnd,{ min:values.firstStart,max:'2026-12-31' })
    assert.deepEqual(bounds.secondStart,{ min:'2026-12-16',max:values.secondEnd })
    assert.deepEqual(bounds.secondEnd,{ min:values.secondStart,max:values.endDate })
    assert.equal(dateBounds({ ...values, firstEnd:'2026-12-31' }).secondStart.min,'2027-01-01')
    assert.equal(splitTerms({ startDate:'2026-05-01', endDate:'' }),null)
    assert.equal(splitTerms({ startDate:'2026-02-29', endDate:'2026-05-01' }),null)
    assert.match(calendarErrors({ ...values, firstStart:'2026-02-29' }).firstStart, /valid calendar date/)
    const leap = splitTerms({ startDate:'2028-02-28', endDate:'2028-03-01' })
    assert.deepEqual(leap,{ firstStart:'2028-02-28', firstEnd:'2028-02-29', secondStart:'2028-03-01', secondEnd:'2028-03-01' })
    const short = { name:'Short year',startDate:'2030-12-31',endDate:'2031-01-01' }
    const form = { ...short,...splitTerms(short) }
    assert.deepEqual(calendarErrors(form),{})
    const saved = await admin('POST','/years',form,201)
    assert.ok(saved.id)
  })

  it('validates the catalogue and enforces HOD scope and read-only roles', async () => {
    for (const patch of [{name:' '},{code:''},{credits:-1},{type:'Unknown'}]) {
      await hod('POST','/subjects',{ ...subject,...patch },400)
    }
    subjectId = (await hod('POST','/subjects',subject,201)).id
    await hod('POST','/subjects',{ ...subject,code:'cs101' },409)
    await api('h2','POST','/subjects',subject,201)
    await api('h2','PUT','/subjects/'+subjectId,subject,404)
    await hod('GET','/subjects?departmentId=other',undefined,403)
    for (const user of ['t','a1','A1']) await api(user,'POST','/subjects',subject,403)
    await api('A1','GET','/my-subjects',undefined,403)
    await api('t','GET','/me',undefined,403)
    assert.equal((await admin('GET','/subjects?departmentId=d')).subjects.length,1)
  })

  it('validates semester pairs, unique offerings and eligible faculty', async () => {
    const data = { subjectId, yearId:first, studyYear:1, semester:1 }
    for (const patch of [{semester:3},{studyYear:0},{semester:9},{teacherId:'outside'},{teacherId:'inactive'}]) {
      await hod('POST','/offerings',{ ...data,...patch },400)
    }
    offeringId = (await hod('POST','/offerings',data,201)).id
    await hod('POST','/offerings',data,409)
    assert.equal((await catalogue()).offerings[0].teacherId,null)
    const route = '/offerings/'+offeringId+'/faculty'
    await api('h2','PUT',route,{ teacherId:'outside' },404)
    assignmentId = (await hod('PUT',route,{ teacherId:'t' })).assignmentId
    await hod('PUT',route,{ teacherId:'t2' },409)
    assert.throws(() => db.prepare("INSERT INTO faculty_assignments VALUES ('x',?,'t2','',NULL)").run(offeringId), /UNIQUE/)
    await hod('PUT',route,{ teacherId:'t2',previousAssignmentId:assignmentId },400)
    assert.equal((await catalogue()).workload[0].count,1)
  })

  it('shares one offering across all sections and limits students to their own allocation', async () => {
    const [offering] = (await teaching('t')).offerings
    assert.deepEqual(offering.classes.map(c => c.section),['A','B','C'])
    assert.deepEqual(offering.students.map(s => s.id),['A1','B1','C1'])
    for (const id of ['A1','B1','C1']) assert.equal((await my(id)).subjects[0].teacherId,'t')
    assert.deepEqual((await api('A2','GET','/me?studentId=A1')).subjects,[])
    assert.equal((await my('A2')).current.semester,3)
    assert.deepEqual((await teaching('t2')).offerings,[])
  })

  it('preserves replacement and removal history independently of advisors', async () => {
    const route = '/offerings/'+offeringId+'/faculty'
    const changed = await hod('PUT',route,{ teacherId:'t2',previousAssignmentId:assignmentId,confirmed:true })
    assert.equal((await my('B1')).subjects[0].teacherId,'t2')
    assert.deepEqual((await teaching('t')).offerings,[])
    await hod('PUT',route,{ teacherId:null,previousAssignmentId:changed.assignmentId,confirmed:true })
    const info = await catalogue()
    assert.equal(info.history.filter(h => h.endedAt).length,2)
    assert.equal(db.prepare("SELECT advisor_id FROM classes WHERE id='A1'").get().advisor_id,'t')
    await hod('PUT',route,{ teacherId:'t' })
    await hod('POST','/offerings',{subjectId, yearId:first, studyYear:1, semester:2, teacherId:'t2'},201)
  })

  it('activates without promotion, freezes prior offerings and preserves exclusions', async () => {
    await admin('POST','/years/'+first+'/activate',{term:2,confirmed:true})
    assert.equal((await my('A1')).current.semester,1)
    await hod('PUT','/subjects/'+subjectId,{ ...subject,name:'New title' })
    assert.equal((await my('A1')).subjects[0].name,subject.name)
    const data = { sourceYearId:first,term:1,targetYearId:first }
    const { version } = await preview(data)
    const body = { ...data, version, excluded:['C1'], confirmed:true }
    await confirm({ ...body,confirmed:false },400)
    assert.equal((await confirm(body)).count,5)
    await confirm(body,409)
    assert.equal((await my('C1')).current.semester,1)
    assert.equal((await my('A1')).subjects[0].teacherId,'t2')
    const info = await overview()
    assert.deepEqual(info.semesters.map(r => r.semester),[2,4,6,8])
    assert.deepEqual(info.semesters.map(r => r.count),[2,1,1,1])
    assert.equal(info.history.length,5)
  })

  it('rejects missing classes and stale previews, requires graduation consent and rolls back mid-batch', async () => {
    const data = { sourceYearId:first,term:2,targetYearId:second }
    db.exec("UPDATE classes SET status='archived' WHERE id='B2'")
    const plan = await preview(data)
    assert.ok(plan.rows.find(r => r.studentId==='B1').issue)
    const body = { ...data,version:plan.version,excluded:[],confirmed:true,confirmGraduation:true }
    await confirm(body,409)
    db.exec("UPDATE classes SET status='active' WHERE id='B2'")
    await confirm(body,409)
    body.version = (await preview(data)).version
    await confirm({ ...body,confirmGraduation:false },400)
    db.exec(`CREATE TRIGGER simulate_failure BEFORE UPDATE ON students WHEN OLD.user_id='A3'
      BEGIN SELECT RAISE(ABORT,'test failure'); END`)
    await confirm(body,500)
    db.exec('DROP TRIGGER simulate_failure')
    assert.equal((await my('A1')).current.classId,'A1')
    assert.equal(db.prepare("SELECT year FROM students WHERE user_id='A1'").get().year,'1')
    assert.equal((await overview()).history.length,5)
    assert.equal((await my('A4')).current.status,'active')
    assert.deepEqual(await confirm(body),{count:5,graduated:1})
    await confirm(body,409)
  })

  it('retains all histories, supports future reuse and excludes graduates from active rosters', async () => {
    await initializeDatabase()
    for (const y of [1,2,3]) {
      const result = await my('A'+y)
      assert.equal(result.current.semester,2*y+1)
      assert.equal(result.current.classId,'A'+(y+1))
      assert.deepEqual(result.history.map(r => r.semester),[2*y,2*y-1])
    }
    assert.equal((await my('A4')).current.status,'graduated')
    const roster = await admin('GET','/api/classes/A4/students')
    assert.deepEqual(roster.map(s => s.id),['A3'])
    assert.equal(db.prepare('SELECT class_id FROM student_attendance').get().class_id,'A1')
    assert.equal((await overview()).years.filter(y => y.activeTerm).length,1)
    await hod('POST','/offerings',{subjectId,yearId:second,studyYear:2,semester:3,teacherId:'t2'},201)
    assert.equal((await my('A1')).subjects[0].name,'New title')
    db.exec("UPDATE users SET active=0 WHERE id='t2'")
    assert.equal((await my('A1')).subjects[0].faculty,null)
    await hod('POST','/subjects/'+subjectId+'/archive',{})
    const info = await catalogue()
    assert.equal(info.offerings.length,3)
    assert.equal(info.offerings.find(o => o.semester===2).teacherId,'t2')
    await hod('POST','/offerings',{subjectId,yearId:second,studyYear:1,semester:1},409)
    assert.deepEqual(db.pragma('foreign_key_check'),[])
  })

  it('integrates new students, section changes, class archival and retained academic status', async () => {
    const student = { name:'New student', registerNo:'NEW001', email:'new@example.test',
      phone:'9876543210', departmentId:'d', year:'1', section:'A' }
    const created = await hod('POST','/api/students',student,201)
    assert.equal(created.semester,1)
    assert.equal(created.accountStatus,'pending')
    assert.ok(created.activationToken)
    const route = '/api/students/' + created.id
    await hod('PUT',route,{ ...student,year:'2' },409)
    await hod('PUT',route,{ ...student,section:'B' })
    await hod('DELETE',route,undefined,409)
    const result = await hod('DELETE','/api/classes/B1')
    assert.equal(result.archived,true)
    const allocations = (await overview()).records.filter(r => r.studentId === created.id)
    assert.equal(allocations.length,3)
    assert.equal(allocations.find(r => r.status==='active').classId,null)
    assert.deepEqual(allocations.filter(r => r.status==='transferred').map(r => r.classId).sort(),['A1','B1'])
    const bootstrap = await admin('GET','/api/bootstrap')
    assert.equal(bootstrap.students.find(s => s.id==='A4').academicStatus,'graduated')
    assert.equal(bootstrap.students.find(s => s.id===created.id).semester,1)
  })

  it('supports later review of excluded students and empty cohorts without changing the active calendar', async () => {
    const request = {sourceYearId:first,term:1,targetYearId:first}
    const plan = await preview(request)
    assert.deepEqual(plan.rows.map(r => r.studentId),['C1'])
    await confirm({ ...request,version:plan.version,excluded:[],confirmed:true })
    assert.deepEqual((await preview(request)).rows,[])
    assert.equal((await overview()).years.find(y => y.activeTerm).id,second)
    assert.equal((await my('C1')).current.semester,2)
    await admin('POST','/years/'+first+'/activate',{term:2,confirmed:true},409)
  })

  it('keeps academic, attendance, class and faculty links intact on rejected identifier changes', async () => {
    const snapshot = () => ['student_attendance','student_academic_records','academic_progressions',
      'classes','faculty_assignments','students','teachers','users'].map(table => db.prepare('SELECT * FROM ' + table).all())
    const before = snapshot()
    const contact = { name:'Attempted edit', email:'edit@example.test',phone:'9876543210',departmentId:'d' }
    await admin('PUT','/api/students/A1',{ ...contact,registerNo:'Other01',year:'2',section:'A' },400)
    await admin('PUT','/api/teachers/t',{ ...contact,employeeId:'Other02',designation:'Professor' },400)
    await admin('PUT','/api/hods/h',{ ...contact,employeeId:'Other03',designation:'Head' },400)
    assert.deepEqual(snapshot(),before)
    assert.deepEqual(db.pragma('foreign_key_check'),[])
  })
})
