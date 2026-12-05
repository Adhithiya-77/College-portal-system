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
process.env.JWT_SECRET = 'test_jwt_secret_at_least_32_characters_long_12345'
process.env.ADMIN_ID = 'ADM001'
process.env.ADMIN_PASSWORD = 'AdminTestPassword@123'
process.env.BCRYPT_ROUNDS = '4'

const { initializeDatabase } = require('../src/db/init')
const { closeDb } = require('../src/db/connection')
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

async function loginAs(loginId, password) {
  const res = await request('POST', '/api/auth/login', { body: { loginId, password } })
  assert.equal(res.status, 200, `Login failed for ${loginId}: ${JSON.stringify(res.data)}`)
  assert.ok(res.data.token)
  assert.equal(res.data.user.password_hash, undefined)
  return res.data
}

describe('CampusConnect Backend API & Security Suite', () => {
  before(async () => {
    await initializeDatabase()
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

  it('1. Auto-creates admin from env and identifies all 4 roles from single login endpoint', async () => {
    const admin = await loginAs('ADM001', process.env.ADMIN_PASSWORD)
    assert.equal(admin.user.role, 'admin')

    const student = await loginAs('731123AD001', 'Student@123')
    assert.equal(student.user.role, 'student')
    assert.equal(student.user.departmentId, 'd-aids')

    const teacher = await loginAs('TCH1001', 'Teacher@123')
    assert.equal(teacher.user.role, 'teacher')
    assert.equal(teacher.user.departmentId, 'd-aids')

    const hod = await loginAs('HOD1001', 'Hod@123')
    assert.equal(hod.user.role, 'hod')
    assert.equal(hod.user.departmentId, 'd-aids')

    const bad = await request('POST', '/api/auth/login', { body: { loginId: 'ADM001', password: 'WrongPassword' } })
    assert.equal(bad.status, 401)
  })

  it('2. Protects unauthenticated routes and revokes tokens on logout', async () => {
    const unauth = await request('GET', '/api/bootstrap')
    assert.equal(unauth.status, 401)

    const { token } = await loginAs('731123AD001', 'Student@123')
    const meBefore = await request('GET', '/api/auth/me', { token })
    assert.equal(meBefore.status, 200)

    const out = await request('POST', '/api/auth/logout', { token })
    assert.equal(out.status, 200)

    const meAfter = await request('GET', '/api/auth/me', { token })
    assert.equal(meAfter.status, 401)
  })

  it('3. Enforces department scope and role permissions for Teacher', async () => {
    const { token } = await loginAs('TCH1001', 'Teacher@123')

    // Teacher can create student in own department (d-aids)
    const createdStudent = await request('POST', '/api/students', {
      token,
      body: {
        name: 'Test Student',
        registerNo: '731123AD999',
        departmentId: 'd-aids',
        year: '3',
        section: 'A',
        email: 'test.ad999@campusconnect.edu',
        phone: '9876543210',
      },
    })
    assert.equal(createdStudent.status, 201)
    assert.equal(createdStudent.data.departmentId, 'd-aids')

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

    const editHodAnn = await request('PUT', '/api/announcements/an3', {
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
    const { token } = await loginAs('HOD1001', 'Hod@123')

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
    const s1 = await loginAs('731123AD001', 'Student@123')
    const reg1 = await request('POST', `/api/events/${ev.data.id}/registrations`, { token: s1.token })
    assert.equal(reg1.status, 201)

    // Second student in d-aids gets 'This event is full.'
    const s2 = await loginAs('731123AD002', 'Welcome@123')
    const reg2 = await request('POST', `/api/events/${ev.data.id}/registrations`, { token: s2.token })
    assert.equal(reg2.status, 400)

    // CSE student cannot register for AI&DS event
    const cseStudent = await loginAs('731123CS001', 'Welcome@123')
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
    const deactivate = await request('PATCH', '/api/users/s2', { token, body: { active: false } })
    assert.equal(deactivate.status, 200)
    assert.equal(deactivate.data.active, false)

    const deactivatedLogin = await request('POST', '/api/auth/login', {
      body: { loginId: '731123AD002', password: 'Welcome@123' },
    })
    assert.equal(deactivatedLogin.status, 403)

    const reactivate = await request('PATCH', '/api/users/s2', { token, body: { active: true } })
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

  it('6. Verifies must_change_password, pagination, club join/leave, announcement expiry, event deadlines, and notification CRUD', async () => {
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

    // Newly created student has mustChangePassword=true; cleared on change-password
    const newStudent = await request('POST', '/api/students', {
      token: admin.token,
      body: {
        name: 'First Login Student',
        registerNo: '731123AD888',
        departmentId: 'd-aids',
        year: '2',
        section: 'A',
        email: 'first.ad888@campusconnect.edu',
        phone: '9876500001',
      },
    })
    assert.equal(newStudent.status, 201)
    assert.equal(newStudent.data.mustChangePassword, true)

    const firstLogin = await loginAs('731123AD888', 'Welcome@123')
    assert.equal(firstLogin.user.mustChangePassword, true)

    const changed = await request('POST', '/api/auth/change-password', {
      token: firstLogin.token,
      body: { currentPassword: 'Welcome@123', newPassword: 'NewSecurePassword@123' },
    })
    assert.equal(changed.status, 200)
    assert.equal(changed.data.user.mustChangePassword, false)

    // Club join / duplicate prevention / members / leave
    const join = await request('POST', '/api/clubs/c1/join', { token: firstLogin.token })
    assert.equal(join.status, 201)

    const dupJoin = await request('POST', '/api/clubs/c1/join', { token: firstLogin.token })
    assert.equal(dupJoin.status, 409)

    const members = await request('GET', '/api/clubs/c1/members', { token: firstLogin.token })
    assert.equal(members.status, 200)
    assert.ok(members.data.some((m) => m.userId === firstLogin.user.id))

    const leave = await request('POST', '/api/clubs/c1/leave', { token: firstLogin.token })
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

    const feed = await request('GET', '/api/announcements/my-feed', { token: firstLogin.token })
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

    const lateReg = await request('POST', `/api/events/${deadlineEv.data.id}/register`, { token: firstLogin.token })
    assert.equal(lateReg.status, 400)

    // Notification unread count, PUT read, PUT read-all, DELETE
    const unreadBefore = await request('GET', '/api/notifications/unread-count', { token: firstLogin.token })
    assert.equal(unreadBefore.status, 200)
    assert.ok(unreadBefore.data.count >= 1)

    const notifs = await request('GET', '/api/notifications', { token: firstLogin.token })
    assert.ok(notifs.data.length >= 1)
    const targetNotifId = notifs.data[0].id

    const markOne = await request('PUT', `/api/notifications/${targetNotifId}/read`, { token: firstLogin.token })
    assert.equal(markOne.status, 200)

    const markAll = await request('PUT', '/api/notifications/read-all', { token: firstLogin.token })
    assert.equal(markAll.status, 200)

    const unreadAfter = await request('GET', '/api/notifications/unread-count', { token: firstLogin.token })
    assert.equal(unreadAfter.data.count, 0)

    const delNotif = await request('DELETE', `/api/notifications/${targetNotifId}`, { token: firstLogin.token })
    assert.equal(delNotif.status, 200)

    // Cleanup
    await request('DELETE', `/api/events/${deadlineEv.data.id}`, { token: admin.token })
    await request('DELETE', `/api/announcements/${expiredAnn.data.id}`, { token: admin.token })
    await request('DELETE', `/api/students/${newStudent.data.id}`, { token: admin.token })
  })
})
