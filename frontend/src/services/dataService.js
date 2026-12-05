// Data layer. Every function resolves to a fresh snapshot of all collections.
// Mock mode applies the rules to localStorage; API mode calls REST endpoints.
import { api, USE_MOCK } from './api'
import { readDb, writeDb, resetDb } from './mockDb'
import { allUsers, today, matchesTarget } from './access'

const uid = (p) => `${p}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`

const mutate = (fn) => {
  const db = readDb()
  fn(db)
  writeDb(db)
  return db
}

const log = (db, departmentId, text) => {
  db.activities.unshift({ id: uid('ac'), departmentId: departmentId || '', text, date: today() })
  db.activities = db.activities.slice(0, 50)
}

const notify = (db, title, message, target, extra = {}) =>
  db.notifications.unshift({ id: uid('n'), title, message, target, date: today(), readBy: [], ...extra })

// A department has at most one HOD.
const releaseDepartment = (db, departmentId, keepId) => {
  if (!departmentId) return
  db.hods.forEach((h) => { if (h.departmentId === departmentId && h.id !== keepId) h.departmentId = '' })
}

function assertUniqueLogin(db, collection, record, id) {
  const key = { students: 'registerNo', teachers: 'employeeId', hods: 'employeeId' }[collection]
  if (!key || !record[key]) return
  const value = record[key].toLowerCase()
  if (allUsers(db).some((u) => u.id !== id && u.loginId.toLowerCase() === value)) {
    throw new Error(`The ID "${record[key]}" is already in use.`)
  }
}

const EMPTY_DB = {
  departments: [],
  students: [],
  teachers: [],
  hods: [],
  admins: [],
  announcements: [],
  clubs: [],
  clubMembers: [],
  events: [],
  registrations: [],
  notifications: [],
  activities: [],
}

export async function fetchAll() {
  if (!USE_MOCK) {
    const token = localStorage.getItem('cc_token') || sessionStorage.getItem('cc_token')
    if (!token) return EMPTY_DB
    try {
      return (await api.get('/bootstrap')).data
    } catch (err) {
      if (err.status === 401 || err.status === 403) {
        localStorage.removeItem('cc_session')
        localStorage.removeItem('cc_token')
        sessionStorage.removeItem('cc_session')
        sessionStorage.removeItem('cc_token')
        return EMPTY_DB
      }
      throw err
    }
  }
  return readDb()
}

export async function saveRecord(collection, record, actor) {
  if (!USE_MOCK) {
    await (record.id ? api.put(`/${collection}/${record.id}`, record) : api.post(`/${collection}`, record))
    return fetchAll()
  }
  return mutate((db) => {
    const list = db[collection]
    const isNew = !record.id
    assertUniqueLogin(db, collection, record, record.id)
    const saved = isNew
      ? { active: true, createdAt: today(), ...record, id: uid(collection[0]) }
      : { ...list.find((r) => r.id === record.id), ...record }

    if (collection === 'events') {
      const taken = db.registrations.filter((r) => r.eventId === saved.id).length
      if (Number(saved.capacity) < taken) throw new Error(`Capacity cannot be below the ${taken} existing registrations.`)
      saved.capacity = Number(saved.capacity)
      saved.status = saved.status || 'scheduled'
    }
    if (collection === 'hods') releaseDepartment(db, saved.departmentId, saved.id)

    if (isNew) list.unshift(saved)
    else list[list.findIndex((r) => r.id === saved.id)] = saved

    if (collection === 'announcements') {
      const existing = db.notifications.find((x) => x.announcementId === saved.id)
      if (existing) Object.assign(existing, { message: saved.title, target: saved.target })
      else if (isNew) notify(db, 'New announcement', saved.title, saved.target, { announcementId: saved.id, readBy: [actor.id] })
    }
    log(db, saved.departmentId, `${actor.name} ${isNew ? 'added' : 'updated'} "${saved.name || saved.title}"`)
  })
}

export async function removeRecord(collection, id, actor) {
  if (!USE_MOCK) {
    await api.delete(`/${collection}/${id}`)
    return fetchAll()
  }
  return mutate((db) => {
    const record = db[collection].find((r) => r.id === id)
    if (!record) return
    if (collection === 'departments') {
      const linked = ['students', 'teachers', 'clubs', 'events', 'announcements'].filter((c) => db[c].some((r) => r.departmentId === id))
      if (linked.length) throw new Error(`Cannot delete: this department still has ${linked.join(', ')}.`)
      releaseDepartment(db, id)
    }
    if (collection === 'students') db.registrations = db.registrations.filter((r) => r.studentId !== id)
    if (collection === 'events') db.registrations = db.registrations.filter((r) => r.eventId !== id)
    if (collection === 'announcements') db.notifications = db.notifications.filter((x) => x.announcementId !== id)
    db[collection] = db[collection].filter((r) => r.id !== id)
    log(db, record.departmentId, `${actor.name} deleted "${record.name || record.title}"`)
  })
}

export async function saveDepartment(record, hodId, actor) {
  if (!USE_MOCK) {
    const body = { ...record, hodId }
    await (record.id ? api.put(`/departments/${record.id}`, body) : api.post('/departments', body))
    return fetchAll()
  }
  return mutate((db) => {
    const clash = db.departments.some((d) => d.id !== record.id && d.code.toLowerCase() === record.code.toLowerCase())
    if (clash) throw new Error(`Department code "${record.code}" already exists.`)
    const id = record.id || uid('d')
    const index = db.departments.findIndex((d) => d.id === id)
    if (index >= 0) db.departments[index] = { ...db.departments[index], ...record }
    else db.departments.push({ ...record, id })
    releaseDepartment(db, id, hodId)
    const hod = db.hods.find((h) => h.id === hodId)
    if (hod) hod.departmentId = id
    log(db, id, `${actor.name} saved department "${record.code}"`)
  })
}

export async function registerForEvent(eventId, studentId) {
  if (!USE_MOCK) {
    await api.post(`/events/${eventId}/registrations`)
    return fetchAll()
  }
  return mutate((db) => {
    const event = db.events.find((e) => e.id === eventId)
    const student = db.students.find((s) => s.id === studentId)
    const taken = db.registrations.filter((r) => r.eventId === eventId)
    if (!event || !student || event.status === 'cancelled' || event.date < today()) throw new Error('Registration is closed for this event.')
    if (event.departmentId && event.departmentId !== student.departmentId) throw new Error('This event is for another department.')
    if (taken.some((r) => r.studentId === studentId)) return
    if (taken.length >= event.capacity) throw new Error('This event is full.')
    db.registrations.push({ id: uid('r'), eventId, studentId, date: today() })
    notify(db, 'Registration confirmed', `You are registered for ${event.name}.`, { userId: studentId })
  })
}

export async function cancelRegistration(eventId, studentId) {
  if (!USE_MOCK) {
    await api.delete(`/events/${eventId}/registrations`)
    return fetchAll()
  }
  return mutate((db) => {
    db.registrations = db.registrations.filter((r) => !(r.eventId === eventId && r.studentId === studentId))
  })
}

export async function cancelEvent(eventId, actor) {
  if (!USE_MOCK) {
    await api.patch(`/events/${eventId}/cancel`)
    return fetchAll()
  }
  return mutate((db) => {
    const event = db.events.find((e) => e.id === eventId)
    if (!event) return
    event.status = 'cancelled'
    db.registrations.filter((r) => r.eventId === eventId)
      .forEach((r) => notify(db, 'Event cancelled', `${event.name} has been cancelled.`, { userId: r.studentId }))
    log(db, event.departmentId, `${actor.name} cancelled "${event.name}"`)
  })
}

export async function setUserActive(user, active) {
  if (!USE_MOCK) {
    await api.patch(`/users/${user.id}`, { active })
    return fetchAll()
  }
  return mutate((db) => {
    const list = db[{ student: 'students', teacher: 'teachers', hod: 'hods', admin: 'admins' }[user.role]]
    const record = list.find((r) => r.id === user.id)
    if (record) record.active = active
  })
}

export async function markRead(user, id) {
  if (!USE_MOCK) {
    await (id ? api.put(`/notifications/${id}/read`) : api.put('/notifications/read-all'))
    return fetchAll()
  }
  return mutate((db) => {
    db.notifications
      .filter((x) => (id ? x.id === id : matchesTarget(x.target, user) || (user.role === 'admin' && x.target.type === 'college')))
      .forEach((x) => { if (!x.readBy.includes(user.id)) x.readBy.push(user.id) })
  })
}

export async function deleteNotification(id) {
  if (!USE_MOCK) {
    await api.delete(`/notifications/${id}`)
    return fetchAll()
  }
  return mutate((db) => {
    db.notifications = db.notifications.filter((x) => x.id !== id)
  })
}

export async function joinClub(clubId, userId) {
  if (!USE_MOCK) {
    await api.post(`/clubs/${clubId}/join`)
    return fetchAll()
  }
  return mutate((db) => {
    db.clubMembers = db.clubMembers || []
    if (!db.clubMembers.some((m) => m.clubId === clubId && m.userId === userId)) {
      db.clubMembers.push({ id: uid('cm'), clubId, userId, role: 'member', joinedAt: today() })
    }
  })
}

export async function leaveClub(clubId, userId) {
  if (!USE_MOCK) {
    await api.post(`/clubs/${clubId}/leave`)
    return fetchAll()
  }
  return mutate((db) => {
    db.clubMembers = (db.clubMembers || []).filter((m) => !(m.clubId === clubId && m.userId === userId))
  })
}

export async function requestPasswordReset(loginId) {
  if (!USE_MOCK) return void (await api.post('/auth/forgot-password', { loginId }))
  mutate((db) => notify(db, 'Password reset request', `Reset requested for Login ID ${loginId}.`, { type: 'role', role: 'admin', departmentId: '' }))
}

export async function resetDemoData() {
  if (!USE_MOCK) {
    throw new Error('Demo data reset is disabled when connected to the live database.')
  }
  resetDb()
  return fetchAll()
}
