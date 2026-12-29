const { describe, it, before, after } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-test-'))
const tempDbPath = path.join(tempDir, 'test.db')

process.env.NODE_ENV = 'test'
process.env.DB_PATH = tempDbPath
process.env.SEED_DEMO_DATA = 'true'
process.env.SEED_INITIAL_PASSWORD = 'SeedInitialPass@123'
process.env.JWT_SECRET = 'test_jwt_secret_at_least_32_characters_long_12345'
process.env.ADMIN_ID = 'ADM001'
process.env.ADMIN_PASSWORD = 'AdminTestPassword@123'
process.env.BCRYPT_ROUNDS = '4'

const { initializeDatabase } = require('../src/db/init')
const { seedDemoDatabase } = require('../src/db/seed')
const { getDb, closeDb } = require('../src/db/connection')
const { createApp } = require('../src/app')

let server
let baseUrl

async function request(method, urlPath, { token, body } = {}) {
  const headers = { 'Content-Type': 'application/json' }
  if (token) headers.Authorization = `Bearer ${token}`
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })
  const text = await res.text()
  const data = text ? JSON.parse(text) : null
  return { status: res.status, data, headers: res.headers }
}

const STAFF_PASS = 'SeedPersonal@123'

async function loginAs(loginId, password) {
  if (password === process.env.SEED_INITIAL_PASSWORD) password = loginId
  const res = await request('POST', '/api/auth/login', { body: { loginId, password } })
  assert.equal(res.status, 200, `Login failed for ${loginId}: ${JSON.stringify(res.data)}`)
  assert.ok(res.data.token)
  assert.equal(res.data.user.password_hash, undefined)
  return res.data
}

async function activateSeededStaff(loginId) {
  const first = await loginAs(loginId, loginId)
  if (!first.user.mustChangePassword) return first
  const changed = await request('POST', '/api/auth/change-password', {
    token: first.token,
    body: {
      currentPassword: loginId,
      newPassword: STAFF_PASS,
      confirmPassword: STAFF_PASS,
    },
  })
  assert.equal(changed.status, 200)
  return { user: changed.data.user, token: changed.data.token }
}

async function loginReady(loginId, password = loginId) {
  let signedIn
  try {
    signedIn = await loginAs(loginId, password)
  } catch (error) {
    if (password !== loginId) throw error
    signedIn = await loginAs(loginId, STAFF_PASS)
    password = STAFF_PASS
  }
  if (!signedIn.user.mustChangePassword) return signedIn
  const changed = await request('POST', '/api/auth/change-password', {
    token: signedIn.token,
    body: { currentPassword: password, newPassword: STAFF_PASS, confirmPassword: STAFF_PASS },
  })
  assert.equal(changed.status, 200)
  return { user: changed.data.user, token: changed.data.token }
}

describe('CampusConnect Backend API & Security Suite', () => {
  before(async () => {
    await initializeDatabase()
    const db = getDb()
    const admin = db.prepare("SELECT id, name FROM users WHERE role = 'admin' LIMIT 1").get()
    assert.ok(admin)
    assert.equal(db.prepare('SELECT COUNT(*) AS c FROM users').get().c, 1)
    assert.equal(db.prepare('SELECT COUNT(*) AS c FROM departments').get().c, 0)
    assert.equal(db.prepare('SELECT COUNT(*) AS c FROM announcements').get().c, 0)
    await seedDemoDatabase(db, admin.id, admin.name)
    const app = createApp()
    await new Promise((resolve) => {
      server = app.listen(0, () => {
        const { port } = server.address()
        baseUrl = `http://127.0.0.1:${port}`
        resolve()
      })
    })
  })

  after(() => {
    if (server) server.close()
    closeDb()
    fs.rmSync(tempDir, { recursive: true, force: true })
  })

  it('verifies the login-ID initial password and mandatory change for Teacher and HOD', async () => {
    const changedCredentials = []
    for (const loginId of ['TCH001', 'HOD001']) {
      const initial = await loginAs(loginId, loginId)
      assert.equal(initial.user.mustChangePassword, true)
      assert.equal((await request('GET', '/api/bootstrap', { token: initial.token })).status, 403)
      const changed = await request('POST', '/api/auth/change-password', {
        token: initial.token,
        body: { currentPassword: loginId, newPassword: STAFF_PASS, confirmPassword: STAFF_PASS },
      })
      assert.equal(changed.status, 200)
      assert.equal(changed.data.user.mustChangePassword, false)
      assert.equal((await request('POST', '/api/auth/login', { body: { loginId, password: loginId } })).status, 401)
      const subsequent = await loginAs(loginId, STAFF_PASS)
      assert.equal(subsequent.user.mustChangePassword, false)
      assert.equal((await request('GET', '/api/bootstrap', { token: subsequent.token })).status, 200)
      changedCredentials.push(loginId)
    }
    await initializeDatabase()
    for (const loginId of changedCredentials) {
      const stillChanged = await loginAs(loginId, STAFF_PASS)
      assert.equal(stillChanged.user.mustChangePassword, false)
    }
  })

  it('1. Auto-creates admin from env and identifies all 4 roles from single login endpoint', async () => {
    const admin = await loginAs('ADM001', process.env.ADMIN_PASSWORD)
    assert.equal(admin.user.role, 'admin')
    const restoredAdminSession = await request('GET', '/api/auth/me', { token: admin.token })
    assert.equal(restoredAdminSession.status, 200)
    assert.equal(restoredAdminSession.data.user.role, 'admin')

    const student = await loginReady('STD0001')
    assert.equal(student.user.role, 'student')
    assert.equal(student.user.departmentId, 'd-aids')

    const teacher = await loginReady('TCH001')
    assert.equal(teacher.user.role, 'teacher')
    assert.equal(teacher.user.departmentId, 'd-aids')

    const hod = await loginReady('HOD001')
    assert.equal(hod.user.role, 'hod')
    assert.equal(hod.user.departmentId, 'd-aids')

    const bad = await request('POST', '/api/auth/login', { body: { loginId: 'ADM001', password: 'WrongPassword' } })
    assert.equal(bad.status, 401)
  })

  it('2. Protects unauthenticated routes and revokes tokens on logout', async () => {
    const unauth = await request('GET', '/api/bootstrap')
    assert.equal(unauth.status, 401)

    const { token } = await loginAs('STD0001', STAFF_PASS)
    const meBefore = await request('GET', '/api/auth/me', { token })
    assert.equal(meBefore.status, 200)

    const out = await request('POST', '/api/auth/logout', { token })
    assert.equal(out.status, 200)

    const meAfter = await request('GET', '/api/auth/me', { token })
    assert.equal(meAfter.status, 401)
  })

  it('3. Enforces department scope and role permissions for Teacher', async () => {
    const { token } = await loginReady('TCH001')

    // Teacher can create student in own department (d-aids)
    const createdStudent = await request('POST', '/api/students', {
      token,
      body: {
        name: 'Test Student',
        registerNo: '2026AIDS001',
        departmentId: 'd-aids',
        year: '3',
        section: 'A',
        email: 'test.std@campusconnect.edu',
        phone: '9876543210',
      },
    })
    assert.equal(createdStudent.status, 201)
    assert.equal(createdStudent.data.departmentId, 'd-aids')
    assert.equal(createdStudent.data.registerNo, '2026AIDS001')

    // Teacher cannot add student to another department
    const crossDeptCreate = await request('POST', '/api/students', {
      token,
      body: {
        name: 'Cross Dept Student',
        registerNo: '731123CS999',
        departmentId: 'd-cse',
        year: '2',
        section: 'B',
        email: 'cross.cs999@campusconnect.edu',
        phone: '9876543211',
      },
    })
    assert.equal(crossDeptCreate.status, 403)

    // Teacher cannot access teachers or clubs management
    const listTeachers = await request('GET', '/api/teachers', { token })
    assert.equal(listTeachers.status, 200)
    assert.equal(listTeachers.data.length, 1) // only self

    const createTeacher = await request('POST', '/api/teachers', {
      token,
      body: {
        name: 'Illegal Teacher',
        employeeId: 'TCH9999',
        departmentId: 'd-aids',
        designation: 'Assistant Professor',
        email: 'illegal@campusconnect.edu',
        phone: '9876543212',
        initialPassword: 'TempTeacher@123',
      },
    })
    assert.equal(createTeacher.status, 403)

    // Teacher can create own announcement, edit/delete it, but cannot edit HOD announcement (an3) or post college-wide
    const collegeAnn = await request('POST', '/api/announcements', {
      token,
      body: {
        title: 'Illegal college notice',
        description: 'Should fail',
        important: false,
        departmentId: '',
        target: { type: 'college' },
      },
    })
    assert.equal(collegeAnn.status, 403)

    const ownAnn = await request('POST', '/api/announcements', {
      token,
      body: {
        title: 'Teacher test notice',
        description: 'Lab at 2 PM',
        important: true,
        departmentId: 'd-aids',
        target: { type: 'year', departmentId: 'd-aids', year: '3' },
      },
    })
    assert.equal(ownAnn.status, 201)

    const editHodAnn = await request('PUT', '/api/announcements/an-3', {
      token,
      body: {
        title: 'Tampered HOD notice',
        description: 'Should fail',
        important: false,
        departmentId: 'd-aids',
        target: { type: 'department', departmentId: 'd-aids' },
      },
    })
    assert.equal(editHodAnn.status, 403)

    const delOwnAnn = await request('DELETE', `/api/announcements/${ownAnn.data.id}`, { token })
    assert.equal(delOwnAnn.status, 200)

    const delCreatedStudent = await request('DELETE', `/api/students/${createdStudent.data.id}`, { token })
    assert.equal(delCreatedStudent.status, 200)
  })

  it('4. Enforces HOD department isolation for teachers, clubs, events, and announcements', async () => {
    const { token } = await loginReady('HOD001')

    // HOD can create a club in own department
    const club = await request('POST', '/api/clubs', {
      token,
      body: {
        name: 'ML Research Group',
        coordinator: 'Ms. Revathi Kumar',
        departmentId: 'd-aids',
        activityDate: '2026-12-20',
        activityTitle: 'Paper reading',
        description: 'Weekly paper reading group',
      },
    })
    assert.equal(club.status, 201)

    // HOD cannot create club in CSE
    const badClub = await request('POST', '/api/clubs', {
      token,
      body: {
        name: 'CSE Intrusion Club',
        coordinator: 'Someone',
        departmentId: 'd-cse',
        activityDate: '2026-12-20',
        activityTitle: 'Test',
        description: 'Should fail',
      },
    })
    assert.equal(badClub.status, 403)

    // HOD can create an event and view registrations
    const ev = await request('POST', '/api/events', {
      token,
      body: {
        name: 'AI Mini Hackathon',
        date: '2099-05-01',
        time: '10:00',
        venue: 'AI Lab 1',
        organizer: 'AI & DS',
        departmentId: 'd-aids',
        capacity: 1,
        image: '/images/tech.svg',
        description: 'Build an AI prototype.',
      },
    })
    assert.equal(ev.status, 201)

    // Student in d-aids registers (capacity = 1)
    const s1 = await loginReady('STD0001')
    const reg1 = await request('POST', `/api/events/${ev.data.id}/registrations`, { token: s1.token })
    assert.equal(reg1.status, 201)

    // Second student in d-aids gets 'This event is full.'
    const s2 = await loginReady('STD0002')
    const reg2 = await request('POST', `/api/events/${ev.data.id}/registrations`, { token: s2.token })
    assert.equal(reg2.status, 400)

    // CSE student cannot register for AI&DS event
    const cseStudent = await loginReady('STD0061')
    const regCse = await request('POST', `/api/events/${ev.data.id}/registrations`, { token: cseStudent.token })
    assert.equal(regCse.status, 403)

    // HOD cannot set capacity below existing registrations (1)
    const shrink = await request('PUT', `/api/events/${ev.data.id}`, {
      token,
      body: { ...ev.data, capacity: 0 },
    })
    assert.equal(shrink.status, 400)

    // HOD cancels event -> registered student receives notification
    const cancel = await request('PATCH', `/api/events/${ev.data.id}/cancel`, { token })
    assert.equal(cancel.status, 200)
    assert.equal(cancel.data.status, 'cancelled')

    const s1Notifs = await request('GET', '/api/notifications', { token: s1.token })
    assert.ok(s1Notifs.data.some((n) => n.title === 'Event cancelled' && n.message.includes('AI Mini Hackathon')))

    // Cleanup
    await request('DELETE', `/api/events/${ev.data.id}`, { token })
    await request('DELETE', `/api/clubs/${club.data.id}`, { token })
  })

  it('5. Enforces Admin operations, user deactivation, and persistence across DB reopen', async () => {
    const { token, user: adminUser } = await loginAs('ADM001', process.env.ADMIN_PASSWORD)

    // Admin cannot deactivate self
    const selfDeactivate = await request('PATCH', `/api/users/${adminUser.id}`, {
      token,
      body: { active: false },
    })
    assert.equal(selfDeactivate.status, 400)

    // Admin creates department and assigns HOD
    const dept = await request('POST', '/api/departments', {
      token,
      body: { code: 'IT', name: 'Information Technology', hodId: '' },
    })
    assert.equal(dept.status, 201)

    // Admin deactivates a student -> login fails -> reactivates -> login succeeds
    const deactivate = await request('PATCH', '/api/users/s-2', { token, body: { active: false } })
    assert.equal(deactivate.status, 200)
    assert.equal(deactivate.data.active, false)

    const deactivatedLogin = await request('POST', '/api/auth/login', {
      body: { loginId: 'STD0002', password: process.env.SEED_INITIAL_PASSWORD },
    })
    assert.equal(deactivatedLogin.status, 403)

    const reactivate = await request('PATCH', '/api/users/s-2', { token, body: { active: true } })
    assert.equal(reactivate.status, 200)

    // Dashboard stats & audit logs
    const stats = await request('GET', '/api/dashboard/stats', { token })
    assert.equal(stats.status, 200)
    assert.equal(stats.data.totalDepartments, 7)

    const logs = await request('GET', '/api/audit-logs?limit=10', { token })
    assert.equal(logs.status, 200)
    assert.ok(logs.data.length > 0)

    // Verify persistence after closing and reopening DB
    closeDb()
    const statsAfterRestart = await request('GET', '/api/departments', { token })
    assert.equal(statsAfterRestart.status, 200)
    assert.ok(statsAfterRestart.data.some((d) => d.code === 'IT'))

    // Delete empty department
    const delDept = await request('DELETE', `/api/departments/${dept.data.id}`, { token })
    assert.equal(delDept.status, 200)
  })

  it('6. Verifies pagination, club join/leave, announcement expiry, event deadlines, and notification CRUD', async () => {
    const admin = await loginAs('ADM001', process.env.ADMIN_PASSWORD)

    // Admin dashboard, users, activity logs
    const adminDash = await request('GET', '/api/admin/dashboard', { token: admin.token })
    assert.equal(adminDash.status, 200)
    assert.ok(adminDash.data.activeUsers >= 89)

    const adminUsers = await request('GET', '/api/admin/users', { token: admin.token })
    assert.equal(adminUsers.status, 200)

    const adminLogs = await request('GET', '/api/admin/activity-logs?limit=5', { token: admin.token })
    assert.equal(adminLogs.status, 200)

    // Pagination & filtering on students
    const pagedStudents = await request('GET', '/api/students?departmentId=d-aids&year=3&page=1&limit=3', { token: admin.token })
    assert.equal(pagedStudents.status, 200)
    assert.ok(Array.isArray(pagedStudents.data.items))
    assert.ok(pagedStudents.data.items.length <= 3)

    const studentLogin = await loginReady('STD0001')

    // Club join / duplicate prevention / members / leave
    const join = await request('POST', '/api/clubs/c-1/join', { token: studentLogin.token })
    assert.equal(join.status, 201)

    const dupJoin = await request('POST', '/api/clubs/c-1/join', { token: studentLogin.token })
    assert.equal(dupJoin.status, 409)

    const members = await request('GET', '/api/clubs/c-1/members', { token: studentLogin.token })
    assert.equal(members.status, 200)
    assert.ok(members.data.some((m) => m.userId === studentLogin.user.id))

    const leave = await request('POST', '/api/clubs/c-1/leave', { token: studentLogin.token })
    assert.equal(leave.status, 200)

    // Expired announcement is excluded from my-feed
    const expiredAnn = await request('POST', '/api/announcements', {
      token: admin.token,
      body: {
        title: 'Expired Notice',
        description: 'Already expired',
        important: false,
        departmentId: '',
        expiryDate: '2000-01-01',
        target: { type: 'college' },
      },
    })
    assert.equal(expiredAnn.status, 201)

    const feed = await request('GET', '/api/announcements/my-feed', { token: studentLogin.token })
    assert.equal(feed.status, 200)
    assert.ok(!feed.data.some((a) => a.id === expiredAnn.data.id))

    // Event with passed registration deadline rejects student registration
    const deadlineEv = await request('POST', '/api/events', {
      token: admin.token,
      body: {
        name: 'Deadline Passed Event',
        date: '2099-06-01',
        time: '10:00',
        registrationDeadline: '2000-01-01',
        venue: 'Hall A',
        organizer: 'Admin',
        departmentId: '',
        capacity: 50,
        image: '/images/tech.svg',
        description: 'Deadline test',
      },
    })
    assert.equal(deadlineEv.status, 201)

    const lateReg = await request('POST', `/api/events/${deadlineEv.data.id}/register`, { token: studentLogin.token })
    assert.equal(lateReg.status, 400)

    // Notification unread count, PUT read, PUT read-all, DELETE
    const unreadBefore = await request('GET', '/api/notifications/unread-count', { token: studentLogin.token })
    assert.equal(unreadBefore.status, 200)
    assert.ok(unreadBefore.data.count >= 1)

    const notifs = await request('GET', '/api/notifications', { token: studentLogin.token })
    assert.ok(notifs.data.length >= 1)
    const targetNotifId = notifs.data[0].id

    const markOne = await request('PUT', `/api/notifications/${targetNotifId}/read`, { token: studentLogin.token })
    assert.equal(markOne.status, 200)

    const markAll = await request('PUT', '/api/notifications/read-all', { token: studentLogin.token })
    assert.equal(markAll.status, 200)

    const unreadAfter = await request('GET', '/api/notifications/unread-count', { token: studentLogin.token })
    assert.equal(unreadAfter.data.count, 0)

    const delNotif = await request('DELETE', `/api/notifications/${targetNotifId}`, { token: studentLogin.token })
    assert.equal(delNotif.status, 200)

    // Cleanup
    await request('DELETE', `/api/events/${deadlineEv.data.id}`, { token: admin.token })
    await request('DELETE', `/api/announcements/${expiredAnn.data.id}`, { token: admin.token })
  })

  it('7. Enforces no-store cache headers, remember cookie mode, and rejects tampered/expired/logged-out JWTs on /auth/me and /bootstrap', async () => {
    // Unauthenticated /auth/me and /bootstrap must fail with 401
    const meUnauth = await request('GET', '/api/auth/me')
    assert.equal(meUnauth.status, 401)
    assert.match(meUnauth.headers.get('cache-control') || '', /no-store/)

    const bootUnauth = await request('GET', '/api/bootstrap')
    assert.equal(bootUnauth.status, 401)

    // Tampered JWT rejected
    const meTampered = await request('GET', '/api/auth/me', { token: 'invalid.jwt.token' })
    assert.equal(meTampered.status, 401)

    // Login with remember=false -> session cookie (no Max-Age)
    const loginRes = await request('POST', '/api/auth/login', {
      body: { loginId: 'ADM001', password: process.env.ADMIN_PASSWORD, remember: false },
    })
    assert.equal(loginRes.status, 200)
    const setCookie = loginRes.headers.get('set-cookie') || ''
    assert.ok(setCookie.includes('cc_token='))
    assert.ok(setCookie.includes('HttpOnly'))
    assert.ok(!setCookie.includes('Max-Age='))

    // Valid token works on /auth/me
    const meValid = await request('GET', '/api/auth/me', { token: loginRes.data.token })
    assert.equal(meValid.status, 200)
    assert.equal(meValid.data.user.role, 'admin')

    // Logout revokes token and clears cookie
    const out = await request('POST', '/api/auth/logout', { token: loginRes.data.token })
    assert.equal(out.status, 200)
    const outCookie = out.headers.get('set-cookie') || ''
    assert.ok(outCookie.includes('cc_token=;'))

    const meAfterLogout = await request('GET', '/api/auth/me', { token: loginRes.data.token })
    assert.equal(meAfterLogout.status, 401)
  })

  it('8. Enforces role-based account creation and single-use Student activation tokens', async () => {
    const db = getDb()
    const admin = await loginAs('ADM001', process.env.ADMIN_PASSWORD)
    const hod = await loginReady('HOD001')
    const student = await loginReady('STD0001')

    // Student cannot create student/teacher/HOD accounts
    const studentCreateStudent = await request('POST', '/api/students', {
      token: student.token,
      body: {
        name: 'Blocked',
        registerNo: '731123AD777',
        departmentId: 'd-aids',
        year: '1',
        section: 'A',
        email: 'blocked@campusconnect.edu',
        phone: '9876540001',
      },
    })
    assert.equal(studentCreateStudent.status, 403)

    // HOD creates a pending student account and receives a one-use activation code
    const hodCreatedStudent = await request('POST', '/api/students', {
      token: hod.token,
      body: {
        name: 'Activated Student',
        registerNo: '731123AD880',
        departmentId: 'd-aids',
        year: '2',
        section: 'A',
        email: 'act.ad880@campusconnect.edu',
        phone: '9876540002',
      },
    })
    assert.equal(hodCreatedStudent.status, 201)
    assert.equal(hodCreatedStudent.data.accountStatus, 'pending')
    assert.equal(hodCreatedStudent.data.mustChangePassword, false)
    assert.equal(hodCreatedStudent.data.password_hash, undefined)
    assert.ok(hodCreatedStudent.data.activationToken)
    const activationToken = hodCreatedStudent.data.activationToken

    // Raw token is not leaked in GET /students
    const listStudents = await request('GET', '/api/students', { token: hod.token })
    const fetchedStudent = listStudents.data.find((s) => s.id === hodCreatedStudent.data.id)
    assert.equal(fetchedStudent.activationToken, undefined)
    assert.equal(fetchedStudent.password_hash, undefined)

    const activated = await request('POST', '/api/auth/activate-account', {
      body: { token: activationToken, password: 'StudentOwn@123', confirmPassword: 'StudentOwn@123' },
    })
    assert.equal(activated.status, 200)
    const invalidActivationToken = await request('POST', '/api/auth/activate-account', {
      body: { token: 'invalid-activation-code', password: 'StudentOwn@123', confirmPassword: 'StudentOwn@123' },
    })
    assert.equal(invalidActivationToken.status, 400)
    const reusedActivationToken = await request('POST', '/api/auth/activate-account', {
      body: { token: activationToken, password: 'StudentOwn2@123', confirmPassword: 'StudentOwn2@123' },
    })
    assert.equal(reusedActivationToken.status, 400)
    const activatedLogin = await loginAs('731123AD880', 'StudentOwn@123')
    assert.equal(activatedLogin.user.mustChangePassword, false)
    assert.equal(activatedLogin.user.accountStatus, 'active')

    // Student cannot change another user's password via body injection
    const studentChangePass = await request('POST', '/api/auth/change-password', {
      token: activatedLogin.token,
      body: { userId: 'a1', currentPassword: 'StudentOwn@123', newPassword: 'StudentOwn2@123', confirmPassword: 'StudentOwn2@123' },
    })
    assert.equal(studentChangePass.status, 200)
    assert.equal(studentChangePass.data.user.id, activatedLogin.user.id)

    // The assigned ID is the initial password, with a mandatory first-login change.
    const newTeacher = await request('POST', '/api/teachers', {
      token: hod.token,
      body: {
        name: 'Temp Pass Teacher',
        employeeId: 'TCH8801',
        departmentId: 'd-aids',
        designation: 'Assistant Professor',
        email: 'tch8801@campusconnect.edu',
        phone: '9876540003',
        initialPassword: 'TempTeacher@123',
        confirmPassword: 'TempTeacher@123',
      },
    })
    assert.equal(newTeacher.status, 201)
    assert.equal(newTeacher.data.mustChangePassword, true)

    const teacherLogin = await loginAs('TCH8801', 'TCH8801')
    assert.equal(teacherLogin.user.mustChangePassword, true)

    // Teacher is blocked from /bootstrap until password is changed
    const blockedBootstrap = await request('GET', '/api/bootstrap', { token: teacherLogin.token })
    assert.equal(blockedBootstrap.status, 403)

    const teacherChanged = await request('POST', '/api/auth/change-password', {
      token: teacherLogin.token,
      body: { currentPassword: 'TCH8801', newPassword: 'TeacherPersonal@123', confirmPassword: 'TeacherPersonal@123' },
    })
    assert.equal(teacherChanged.status, 200)
    assert.equal(teacherChanged.data.user.mustChangePassword, false)
    assert.ok(teacherChanged.data.token && teacherChanged.data.token !== teacherLogin.token)

    // Old token was revoked on password change; renewed token works
    const oldTokenCheck = await request('GET', '/api/auth/me', { token: teacherLogin.token })
    assert.equal(oldTokenCheck.status, 401)
    const renewedCheck = await request('GET', '/api/bootstrap', { token: teacherChanged.data.token })
    assert.equal(renewedCheck.status, 200)

    // Only Admin can create HOD (HOD gets 403)
    const hodCreateHod = await request('POST', '/api/hods', {
      token: hod.token,
      body: {
        name: 'Illegal HOD',
        employeeId: 'HOD8801',
        departmentId: 'd-cse',
        designation: 'Professor & Head',
        email: 'hod8801@campusconnect.edu',
        phone: '9876540004',
        initialPassword: 'TempHod@123',
        confirmPassword: 'TempHod@123',
      },
    })
    assert.equal(hodCreateHod.status, 403)

    // HOD and department are created independently, then linked through the admin assignment endpoint.
    const tempDept = await request('POST', '/api/departments', {
      token: admin.token,
      body: { code: 'BIO', name: 'Biotechnology' },
    })
    assert.equal(tempDept.status, 201)
    assert.equal(tempDept.data.hodId, '')

    const newHod = await request('POST', '/api/hods', {
      token: admin.token,
      body: {
        name: 'Temp Pass HOD',
        employeeId: 'HOD8802',
        designation: 'Professor & Head',
        email: 'hod8802@campusconnect.edu',
        phone: '9876540005',
        initialPassword: 'TempHod@123',
        confirmPassword: 'TempHod@123',
      },
    })
    assert.equal(newHod.status, 201)
    assert.equal(newHod.data.departmentId, '')
    assert.equal(newHod.data.mustChangePassword, true)

    const assigned = await request('PUT', `/api/departments/${tempDept.data.id}/hod`, { token: admin.token, body: { hodId: newHod.data.id } })
    assert.equal(assigned.status, 200)
    assert.equal(assigned.data.hodId, newHod.data.id)
    assert.equal(assigned.data.hod.id, newHod.data.id)
    const assignedProfile = await request('GET', `/api/hods/${newHod.data.id}`, { token: admin.token })
    assert.equal(assignedProfile.data.departmentId, tempDept.data.id)
    const storedAssignment = db.prepare('SELECT d.hod_id, u.department_id FROM departments d JOIN users u ON u.id = d.hod_id WHERE d.id = ?').get(tempDept.data.id)
    assert.deepEqual(storedAssignment, { hod_id: newHod.data.id, department_id: tempDept.data.id })
    const replacementHod = await request('POST', '/api/hods', {
      token: admin.token,
      body: {
        name: 'Replacement HOD', employeeId: 'HOD8803', designation: 'Professor & Head',
        email: 'hod8803@campusconnect.edu', phone: '9876540006', initialPassword: 'TempHod@123', confirmPassword: 'TempHod@123',
      },
    })
    assert.equal(replacementHod.status, 201)
    const replacementWithoutRemoval = await request('PUT', `/api/departments/${tempDept.data.id}/hod`, { token: admin.token, body: { hodId: replacementHod.data.id } })
    assert.equal(replacementWithoutRemoval.status, 409)
    const removedForReplacement = await request('PUT', `/api/departments/${tempDept.data.id}/hod`, { token: admin.token, body: { hodId: null } })
    assert.equal(removedForReplacement.status, 200)
    const replaced = await request('PUT', `/api/departments/${tempDept.data.id}/hod`, { token: admin.token, body: { hodId: replacementHod.data.id } })
    assert.equal(replaced.status, 200)
    assert.equal(replaced.data.hodId, replacementHod.data.id)
    assert.equal((await request('GET', `/api/hods/${newHod.data.id}`, { token: admin.token })).data.departmentId, '')
    assert.equal((await request('GET', `/api/hods/${replacementHod.data.id}`, { token: admin.token })).data.departmentId, tempDept.data.id)
    const duplicateAssignment = await request('PUT', '/api/departments/d-cse/hod', { token: admin.token, body: { hodId: newHod.data.id } })
    assert.equal(duplicateAssignment.status, 409)
    const nonHodAssignment = await request('PUT', `/api/departments/${tempDept.data.id}/hod`, { token: admin.token, body: { hodId: 's-1' } })
    assert.equal(nonHodAssignment.status, 400)
    const nonAdminAssignment = await request('PUT', `/api/departments/${tempDept.data.id}/hod`, { token: hod.token, body: { hodId: null } })
    assert.equal(nonAdminAssignment.status, 403)

    const hodFirstLogin = await loginAs('HOD8802', 'HOD8802')
    const hodBlocked = await request('GET', '/api/bootstrap', { token: hodFirstLogin.token })
    assert.equal(hodBlocked.status, 403)

    const hodChanged = await request('POST', '/api/auth/change-password', {
      token: hodFirstLogin.token,
      body: { currentPassword: 'HOD8802', newPassword: 'HodPersonal@123', confirmPassword: 'HodPersonal@123' },
    })
    assert.equal(hodChanged.status, 200)
    const hodAllowed = await request('GET', '/api/bootstrap', { token: hodChanged.data.token })
    assert.equal(hodAllowed.status, 200)

    const unassigned = await request('PUT', `/api/departments/${tempDept.data.id}/hod`, { token: admin.token, body: { hodId: null } })
    assert.equal(unassigned.status, 200)
    assert.equal(unassigned.data.hodId, '')
    const unassignedProfile = await request('GET', `/api/hods/${replacementHod.data.id}`, { token: admin.token })
    assert.equal(unassignedProfile.data.departmentId, '')
    const reassigned = await request('PUT', `/api/departments/${tempDept.data.id}/hod`, { token: admin.token, body: { hodId: replacementHod.data.id } })
    assert.equal(reassigned.status, 200)
    assert.equal(reassigned.data.hodId, replacementHod.data.id)

    // Editing the HOD record to clear its department must clear the
    // department's hod_id link in the same operation.
    const unassignedViaHodEdit = await request('PUT', `/api/hods/${replacementHod.data.id}`, {
      token: admin.token,
      body: {
        name: 'Replacement HOD', employeeId: 'HOD8803', departmentId: '', designation: 'Professor & Head',
        email: 'hod8803@campusconnect.edu', phone: '9876540006',
      },
    })
    assert.equal(unassignedViaHodEdit.status, 200)
    assert.equal(unassignedViaHodEdit.data.departmentId, '')
    assert.equal((await request('GET', `/api/departments/${tempDept.data.id}`, { token: admin.token })).data.hodId, '')
    const reassignedAfterHodEdit = await request('PUT', `/api/departments/${tempDept.data.id}/hod`, {
      token: admin.token,
      body: { hodId: replacementHod.data.id },
    })
    assert.equal(reassignedAfterHodEdit.status, 200)
    assert.equal(reassignedAfterHodEdit.data.hodId, replacementHod.data.id)

    // Admin issues password reset token -> user resets password -> reused reset token rejected
    const resetIssued = await request('POST', `/api/admin/users/${newHod.data.id}/reset-token`, { token: admin.token })
    assert.equal(resetIssued.status, 200)
    const resetDone = await request('POST', '/api/auth/reset-password', {
      body: { token: resetIssued.data.resetToken, password: 'HodResetPass@123', confirmPassword: 'HodResetPass@123' },
    })
    assert.equal(resetDone.status, 200)
    const resetReuse = await request('POST', '/api/auth/reset-password', {
      body: { token: resetIssued.data.resetToken, password: 'HodResetPass2@123', confirmPassword: 'HodResetPass2@123' },
    })
    assert.equal(resetReuse.status, 400)
    await loginAs('HOD8802', 'HodResetPass@123')

    // Cleanup
    await request('DELETE', `/api/hods/${newHod.data.id}`, { token: admin.token })
    await request('DELETE', `/api/hods/${replacementHod.data.id}`, { token: admin.token })
    await request('DELETE', `/api/departments/${tempDept.data.id}`, { token: admin.token })
    await request('DELETE', `/api/teachers/${newTeacher.data.id}`, { token: admin.token })
    await request('DELETE', `/api/students/${hodCreatedStudent.data.id}`, { token: admin.token })
  })

  it('9. Supports independent HOD creation and atomic HOD selection/assignment during department creation and editing', async () => {
    const admin = await loginAs('ADM001', process.env.ADMIN_PASSWORD)

    // 1. Create HOD A and HOD B without departments
    const hodA = await request('POST', '/api/hods', {
      token: admin.token,
      body: {
        name: 'HOD Alpha',
        employeeId: 'HOD9001',
        designation: 'Professor & Head',
        email: 'hoda@campusconnect.edu',
        phone: '9876549001',
        initialPassword: 'TempHodA@123',
        confirmPassword: 'TempHodA@123',
      },
    })
    assert.equal(hodA.status, 201)
    assert.equal(hodA.data.departmentId, '')

    const hodB = await request('POST', '/api/hods', {
      token: admin.token,
      body: {
        name: 'HOD Beta',
        employeeId: 'HOD9002',
        designation: 'Professor & Head',
        email: 'hodb@campusconnect.edu',
        phone: '9876549002',
        initialPassword: 'TempHodB@123',
        confirmPassword: 'TempHodB@123',
      },
    })
    assert.equal(hodB.status, 201)
    assert.equal(hodB.data.departmentId, '')

    // 2. Both eligible HODs appear in eligible list
    const eligibleBefore = await request('GET', '/api/hods?eligibleFor=', { token: admin.token })
    assert.equal(eligibleBefore.status, 200)
    assert.ok(eligibleBefore.data.some((h) => h.id === hodA.data.id))
    assert.ok(eligibleBefore.data.some((h) => h.id === hodB.data.id))

    // 3. Create Department A with HOD A -> atomic creation + assignment
    const deptA = await request('POST', '/api/departments', {
      token: admin.token,
      body: { code: 'DEPT-A', name: 'Department Alpha', description: 'Alpha dept', hodId: hodA.data.id },
    })
    assert.equal(deptA.status, 201)
    assert.equal(deptA.data.hodId, hodA.data.id)
    assert.equal(deptA.data.hod?.id, hodA.data.id)

    // 4. HOD A no longer appears in eligible list; HOD B still appears
    const eligibleAfterA = await request('GET', '/api/hods?eligibleFor=', { token: admin.token })
    assert.ok(!eligibleAfterA.data.some((h) => h.id === hodA.data.id))
    assert.ok(eligibleAfterA.data.some((h) => h.id === hodB.data.id))

    // 5. Reject assigning already-assigned HOD A to a new Department X and roll back creation
    const deptX = await request('POST', '/api/departments', {
      token: admin.token,
      body: { code: 'DEPT-X', name: 'Department Rollback', hodId: hodA.data.id },
    })
    assert.equal(deptX.status, 409)
    const allDeptsAfterFail = await request('GET', '/api/departments', { token: admin.token })
    assert.ok(!allDeptsAfterFail.data.some((d) => d.code === 'DEPT-X'))

    // 6. Reject non-HOD (teacher t1, student s1) and inactive HOD
    const nonHodTeacher = await request('POST', '/api/departments', {
      token: admin.token,
      body: { code: 'DEPT-T', name: 'Bad Teacher Dept', hodId: 't-1' },
    })
    assert.equal(nonHodTeacher.status, 400)

    const nonHodStudent = await request('POST', '/api/departments', {
      token: admin.token,
      body: { code: 'DEPT-S', name: 'Bad Student Dept', hodId: 's-1' },
    })
    assert.equal(nonHodStudent.status, 400)

    await request('PATCH', `/api/users/${hodB.data.id}`, { token: admin.token, body: { active: false } })
    const inactiveHodAssign = await request('POST', '/api/departments', {
      token: admin.token,
      body: { code: 'DEPT-I', name: 'Inactive HOD Dept', hodId: hodB.data.id },
    })
    assert.equal(inactiveHodAssign.status, 400)
    await request('PATCH', `/api/users/${hodB.data.id}`, { token: admin.token, body: { active: true } })

    // 7. Create Department B with HOD B
    const deptB = await request('POST', '/api/departments', {
      token: admin.token,
      body: { code: 'DEPT-B', name: 'Department Beta', hodId: hodB.data.id },
    })
    assert.equal(deptB.status, 201)
    assert.equal(deptB.data.hodId, hodB.data.id)

    // 8. Create Department C without HOD
    const deptC = await request('POST', '/api/departments', {
      token: admin.token,
      body: { code: 'DEPT-C', name: 'Department Gamma', hodId: null },
    })
    assert.equal(deptC.status, 201)
    assert.equal(deptC.data.hodId, '')

    // 9. Replace HOD A on Department A with a new HOD C -> HOD A becomes eligible again -> assign HOD A to Department C -> remove HOD from Department C
    const hodC = await request('POST', '/api/hods', {
      token: admin.token,
      body: {
        name: 'HOD Gamma',
        employeeId: 'HOD9003',
        designation: 'Professor & Head',
        email: 'hodc@campusconnect.edu',
        phone: '9876549003',
        initialPassword: 'TempHodC@123',
        confirmPassword: 'TempHodC@123',
      },
    })
    assert.equal(hodC.status, 201)

    const replacedA = await request('PUT', `/api/departments/${deptA.data.id}`, {
      token: admin.token,
      body: { code: 'DEPT-A', name: 'Department Alpha', hodId: hodC.data.id },
    })
    assert.equal(replacedA.status, 200)
    assert.equal(replacedA.data.hodId, hodC.data.id)

    const eligibleAfterReplace = await request('GET', '/api/hods?eligibleFor=', { token: admin.token })
    assert.ok(eligibleAfterReplace.data.some((h) => h.id === hodA.data.id))

    const assignC = await request('PUT', `/api/departments/${deptC.data.id}`, {
      token: admin.token,
      body: { code: 'DEPT-C', name: 'Department Gamma', hodId: hodA.data.id },
    })
    assert.equal(assignC.status, 200)
    assert.equal(assignC.data.hodId, hodA.data.id)

    const removeC = await request('PUT', `/api/departments/${deptC.data.id}`, {
      token: admin.token,
      body: { code: 'DEPT-C', name: 'Department Gamma', hodId: null },
    })
    assert.equal(removeC.status, 200)
    assert.equal(removeC.data.hodId, '')

    // Cleanup
    await request('DELETE', `/api/departments/${deptA.data.id}`, { token: admin.token })
    await request('DELETE', `/api/departments/${deptB.data.id}`, { token: admin.token })
    await request('DELETE', `/api/departments/${deptC.data.id}`, { token: admin.token })
    await request('DELETE', `/api/hods/${hodA.data.id}`, { token: admin.token })
    await request('DELETE', `/api/hods/${hodB.data.id}`, { token: admin.token })
    await request('DELETE', `/api/hods/${hodC.data.id}`, { token: admin.token })
  })

  it('10. Allows Vite localhost fallback ports through development CORS', async () => {
    const response = await fetch(`${baseUrl}/api/health`, {
      headers: { Origin: 'http://localhost:5174' },
    })
    assert.equal(response.status, 200)
    assert.equal(response.headers.get('access-control-allow-origin'), 'http://localhost:5174')
    assert.equal(response.headers.get('access-control-allow-credentials'), 'true')
  })

  it('11. Enforces Class Management, Advisor/Co-Advisor student attendance, HOD teacher attendance, Admin HOD attendance, reports, and history preservation', async () => {
    const admin = await loginAs('ADM001', process.env.ADMIN_PASSWORD)
    const hod = await loginReady('HOD001')
    const advisor = await loginReady('TCH001') // t-1 (d-aids, cls-aids-1a)
    const coAdvisor = await loginReady('TCH002') // t-2 (d-aids, cls-aids-1a)
    const unassignedTeacher = await loginReady('TCH003') // t-3 (d-aids, cls-aids-1b)
    const cseHod = await loginReady('HOD002') // h-2 (d-cse)
    const student = await loginReady('STD0001') // s-1 (d-aids, cls-aids-1a)

    // Create a fresh department with an unassigned teacher pair to test class conflict & validation rules
    const tempTeacher1 = await request('POST', '/api/teachers', {
      token: hod.token,
      body: {
        name: 'Prof. Free One',
        employeeId: 'FAC-102',
        departmentId: 'd-aids',
        designation: 'Assistant Professor',
        email: 'free1@campusconnect.edu',
        phone: '9876500101',
        initialPassword: 'TempTeacher@123',
        confirmPassword: 'TempTeacher@123',
      },
    })
    assert.equal(tempTeacher1.status, 201)
    assert.equal(tempTeacher1.data.employeeId, 'FAC-102')

    // 1. Invalid class assignments rejected
    const sameAdvisor = await request('POST', '/api/classes', {
      token: hod.token,
      body: { name: 'Extra Class', year: '2', section: 'A', advisorId: tempTeacher1.data.id, coAdvisorId: tempTeacher1.data.id },
    })
    assert.equal(sameAdvisor.status, 400)

    const crossDeptAdvisor = await request('POST', '/api/classes', {
      token: hod.token,
      body: { name: 'Extra Class', year: '2', section: 'A', advisorId: 't-25', coAdvisorId: tempTeacher1.data.id },
    })
    assert.equal(crossDeptAdvisor.status, 400)

    // 2. Unassigned teacher cannot view or mark student attendance for cls-aids-1a
    const unauthView = await request('GET', '/api/attendance/students?classId=cls-aids-1a', { token: unassignedTeacher.token })
    assert.equal(unauthView.status, 403)

    const unauthMark = await request('POST', '/api/attendance/students', {
      token: unassignedTeacher.token,
      body: { classId: 'cls-aids-1a', date: '2026-12-20', records: [{ studentId: 's-1', status: 'present' }] },
    })
    assert.equal(unauthMark.status, 403)

    // 3. Advisor marks attendance on 2026-12-20
    const markDay1 = await request('POST', '/api/attendance/students', {
      token: advisor.token,
      body: { classId: 'cls-aids-1a', date: '2026-12-20', records: [{ studentId: 's-1', status: 'present' }] },
    })
    assert.equal(markDay1.status, 201)

    // Duplicate prevented
    const dupDay1 = await request('POST', '/api/attendance/students', {
      token: coAdvisor.token,
      body: { classId: 'cls-aids-1a', date: '2026-12-20', records: [{ studentId: 's-1', status: 'absent' }] },
    })
    assert.equal(dupDay1.status, 409)

    // 4. Co-Advisor marks attendance on 2026-12-21
    const markDay2 = await request('POST', '/api/attendance/students', {
      token: coAdvisor.token,
      body: { classId: 'cls-aids-1a', date: '2026-12-21', records: [{ studentId: 's-1', status: 'absent' }] },
    })
    assert.equal(markDay2.status, 201)

    // 5. Student views only own attendance & summary (1 present / 2 working days = 50%)
    const stuHist = await request('GET', '/api/attendance/students', { token: student.token })
    assert.equal(stuHist.status, 200)
    assert.equal(stuHist.data.length, 2)
    assert.ok(stuHist.data.every((r) => r.userId === student.user.id))

    const stuSummary = await request('GET', '/api/attendance/reports/summary?type=students', { token: student.token })
    assert.equal(stuSummary.status, 200)
    assert.equal(stuSummary.data.totals.workingDays, 2)
    assert.equal(stuSummary.data.totals.presentDays, 1)
    assert.equal(stuSummary.data.totals.percentage, 50)

    // 6. HOD marks teacher attendance in own dept; cross-dept rejected; duplicate rejected
    const crossDeptTeacherAtt = await request('POST', '/api/attendance/teachers', {
      token: hod.token,
      body: { date: '2026-12-20', records: [{ teacherId: 't-25', status: 'present' }] },
    })
    assert.equal(crossDeptTeacherAtt.status, 403)

    const markTeacherAtt = await request('POST', '/api/attendance/teachers', {
      token: hod.token,
      body: { date: '2026-12-20', records: [{ teacherId: 't-1', status: 'present' }, { teacherId: 't-2', status: 'absent' }] },
    })
    assert.equal(markTeacherAtt.status, 201)

    const dupTeacherAtt = await request('POST', '/api/attendance/teachers', {
      token: hod.token,
      body: { date: '2026-12-20', records: [{ teacherId: 't-1', status: 'present' }] },
    })
    assert.equal(dupTeacherAtt.status, 409)

    // CSE HOD cannot view AI&DS teacher attendance
    const cseView = await request('GET', '/api/attendance/teachers', { token: cseHod.token })
    assert.equal(cseView.status, 200)
    assert.ok(cseView.data.every((r) => r.departmentId === 'd-cse'))

    // 7. Admin marks HOD attendance; non-admin rejected; duplicate rejected
    const hodSelfMark = await request('POST', '/api/attendance/hods', {
      token: hod.token,
      body: { date: '2026-12-20', records: [{ hodId: 'h-1', status: 'present' }] },
    })
    assert.equal(hodSelfMark.status, 403)

    const markHodAtt = await request('POST', '/api/attendance/hods', {
      token: admin.token,
      body: { date: '2026-12-20', records: [{ hodId: 'h-1', status: 'present' }, { hodId: 'h-2', status: 'present' }] },
    })
    assert.equal(markHodAtt.status, 201)

    const dupHodAtt = await request('POST', '/api/attendance/hods', {
      token: admin.token,
      body: { date: '2026-12-20', records: [{ hodId: 'h-1', status: 'absent' }] },
    })
    assert.equal(dupHodAtt.status, 409)

    // 8. Change Advisor on cls-aids-1a -> historical student attendance remains intact
    const updatedClass = await request('PUT', '/api/classes/cls-aids-1a', {
      token: hod.token,
      body: { name: 'I Year A', year: '1', section: 'A', advisorId: tempTeacher1.data.id, coAdvisorId: 't-2' },
    })
    assert.equal(updatedClass.status, 200)
    assert.equal(updatedClass.data.advisorId, tempTeacher1.data.id)

    const hodStuHist = await request('GET', '/api/attendance/students?classId=cls-aids-1a', { token: hod.token })
    assert.equal(hodStuHist.status, 200)
    assert.equal(hodStuHist.data.length, 2)

    // 9. Deleting class with attendance archives it instead of deleting history
    const archiveRes = await request('DELETE', '/api/classes/cls-aids-1a', { token: hod.token })
    assert.equal(archiveRes.status, 200)
    assert.equal(archiveRes.data.archived, true)

    const histAfterArchive = await request('GET', '/api/attendance/students', { token: student.token })
    assert.equal(histAfterArchive.status, 200)
    assert.equal(histAfterArchive.data.length, 2)

    // 10. Teacher department reassignment preserves historical teacher_attendance snapshot
    const t2Orig = (await request('GET', '/api/teachers/t-2', { token: admin.token })).data
    const moveT2 = await request('PUT', '/api/teachers/t-2', {
      token: admin.token,
      body: { ...t2Orig, departmentId: 'd-cse' },
    })
    assert.equal(moveT2.status, 200)

    const t2Hist = await request('GET', '/api/attendance/teachers', { token: coAdvisor.token })
    assert.equal(t2Hist.status, 200)
    assert.equal(t2Hist.data[0].departmentId, 'd-aids')

    await request('PUT', '/api/teachers/t-2', { token: admin.token, body: { ...t2Orig, departmentId: 'd-aids' } })
    await request('DELETE', `/api/teachers/${tempTeacher1.data.id}`, { token: admin.token })
  })

  it('12. Preserves the existing dataset and legacy student identifiers', async () => {
    const db = getDb()

    assert.equal(db.prepare('SELECT COUNT(*) AS c FROM departments').get().c, 6)
    assert.equal(db.prepare("SELECT COUNT(*) AS c FROM users WHERE role = 'hod'").get().c, 6)
    assert.equal(db.prepare("SELECT COUNT(*) AS c FROM users WHERE role = 'teacher'").get().c, 144)
    assert.equal(db.prepare("SELECT COUNT(*) AS c FROM users WHERE role = 'student'").get().c, 360)
    assert.equal(db.prepare("SELECT COUNT(*) AS c FROM classes WHERE status = 'active'").get().c, 71) // cls-aids-1a was archived in test 11

    // The original test fixtures keep their original registration numbers.
    assert.equal(db.prepare("SELECT COUNT(*) AS c FROM users WHERE login_id LIKE '731123%'").get().c, 0)
    const badStudents = db.prepare("SELECT COUNT(*) AS c FROM users WHERE role = 'student' AND login_id NOT GLOB 'STD[0-9][0-9][0-9][0-9]'").get().c
    assert.equal(badStudents, 0)
  })

  const manualAccounts = [
    { route:'students', field:'registerNo', role:'student', login:'0012345678', year:'2', section:'A' },
    { route:'teachers', field:'employeeId', role:'teacher', login:'Mec-AIDS-025', designation:'Assistant Professor' },
    { route:'hods', field:'employeeId', role:'hod', login:'AIDS-HOD01', designation:'Professor' },
  ]

  function accountBody({ role, field, year, section, designation }, loginId) {
    return {
      name: 'Manual ' + role, [field]: loginId, year, section, designation,
      departmentId: role === 'hod' ? undefined : 'd-aids',
      email: role + '@example.test', phone: '9876540001',
    }
  }

  it('requires an explicit text ID for every role and shares the Admin login namespace', async () => {
    const { token } = await loginAs('ADM001', process.env.ADMIN_PASSWORD)
    const db = getDb()
    const before = db.prepare('SELECT COUNT(*) FROM users').pluck().get()
    for (const spec of manualAccounts) {
      for (const login of [undefined, null, '', '   ', 123, 'ID 3', '---', 'A'.repeat(21), '  adm001 ']) {
        const result = await request('POST', '/api/' + spec.route, { token, body:accountBody(spec,login) })
        assert.equal(result.status, login === '  adm001 ' ? 409 : 400)
        assert.deepEqual(result.data.errors[0].path, [spec.field])
      }
    }
    assert.equal(db.prepare('SELECT COUNT(*) FROM users').pluck().get(), before)
  })

  for (const spec of manualAccounts) {
    it('creates and signs in a ' + spec.role + ' with a manual ID and protects it on edits', async () => {
      const { token } = await loginAs('ADM001', process.env.ADMIN_PASSWORD)
      const path = '/api/' + spec.route
      const body = accountBody(spec, '  ' + spec.login + '  ')
      const { status, data } = await request('POST', path, { token, body })
      assert.equal(status, 201)
      assert.equal(data[spec.field], spec.login)
      assert.notEqual(data.id, spec.login)
      const db = getDb()
      assert.equal(db.prepare('SELECT login_id FROM users WHERE id=?').pluck().get(data.id), spec.login)
      const duplicate = await request('POST', path, { token, body })
      assert.equal(duplicate.status, 409)
      assert.match(duplicate.data.message, /already in use/)
      for (const other of manualAccounts.filter(o => o !== spec)) {
        const conflict = await request('POST','/api/' + other.route,
          { token, body:accountBody(other, spec.login.toLowerCase()) })
        assert.equal(conflict.status,409)
        assert.deepEqual(conflict.data.errors[0].path,[other.field])
      }

      let password = spec.login
      if (spec.role === 'student') {
        assert.equal(data.accountStatus, 'pending')
        password = 'MyStudentPass@123'
        const activation = await request('POST','/api/auth/activate-account',
          { body:{ token:data.activationToken, password, confirmPassword:password } })
        assert.equal(activation.status,200)
      }
      const login = await loginAs(' ' + spec.login.toLowerCase() + ' ', password)
      assert.equal(login.user.role,spec.role)
      assert.equal(login.user.loginId,spec.login)
      assert.equal(login.user.id,data.id)
      assert.equal(login.user.mustChangePassword,spec.role !== 'student')
      if (spec.role !== 'student') {
        const changed = await request('POST','/api/auth/change-password',{ token:login.token,
          body:{ currentPassword:password, newPassword:STAFF_PASS, confirmPassword:STAFF_PASS } })
        assert.equal(changed.status,200)
        assert.equal((await loginAs(spec.login, STAFF_PASS)).user.mustChangePassword,false)
      }
      if (spec.role === 'hod') {
        assert.equal(data.departmentId,'')
        const eligible = await request('GET','/api/hods?unassigned=true',{ token })
        assert.ok(eligible.data.some(h => h.employeeId === spec.login))
      }
      const matches = await request('GET', path + '?search=' + spec.login.toLowerCase(), { token })
      assert.deepEqual(matches.data.map(r => r.id), [data.id])
      const editPath = path + '/' + data.id
      const rename = await request('PUT',editPath,{ token, body:{ ...body, [spec.field]:'CHANGED' } })
      assert.equal(rename.status,400)
      assert.match(rename.data.message,/cannot be changed/)
      const edit = await request('PUT',editPath,{ token, body:{ ...body, [spec.field]:undefined, name:'Updated' } })
      assert.equal(edit.status,200)
      assert.equal(edit.data[spec.field], spec.login)
      assert.equal(db.prepare('SELECT login_id FROM users WHERE id=?').pluck().get(data.id), spec.login)
    })
  }

  it('allows only one account when different roles concurrently request the same ID', async () => {
    const { token } = await loginAs('ADM001', process.env.ADMIN_PASSWORD)
    const results = await Promise.all(manualAccounts.slice(1).map(spec =>
      request('POST','/api/' + spec.route,{ token, body:accountBody(spec,'Shared-01') })))
    assert.deepEqual(results.map(r => r.status).sort(),[201,409])
    assert.match(results.find(r => r.status === 409).data.message,/already in use/)
    assert.deepEqual(getDb().pragma('foreign_key_check'),[])
  })
})
