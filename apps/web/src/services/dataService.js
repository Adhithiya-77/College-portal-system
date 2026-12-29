import { api } from './api'

export const EMPTY_DB = {
  departments: [],
  classes: [],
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
  const { data } = await api.get('/bootstrap')
  return data
}

export async function saveRecord(collection, record, _actor, onSaved) {
  const { data } = await (record.id ? api.put(`/${collection}/${record.id}`, record) : api.post(`/${collection}`, record))
  if (onSaved) onSaved(data)
  return fetchAll()
}

export async function reissueActivationToken(studentId) {
  const { data } = await api.post(`/students/${studentId}/activation-token`)
  return data
}

export async function issueResetToken(userId) {
  const { data } = await api.post(`/admin/users/${userId}/reset-token`)
  return data
}

export async function removeRecord(collection, id) {
  await api.delete(`/${collection}/${id}`)
  return fetchAll()
}

export async function saveDepartment(record) {
  await (record.id ? api.put(`/departments/${record.id}`, record) : api.post('/departments', record))
  return fetchAll()
}

export async function fetchEligibleHods(departmentId = '') {
  const { data } = await api.get('/hods', { params: { eligibleFor: departmentId || '' } })
  return data
}

export async function assignDepartmentHod(departmentId, hodId) {
  await api.put(`/departments/${departmentId}/hod`, { hodId })
  return fetchAll()
}

export async function registerForEvent(eventId) {
  await api.post(`/events/${eventId}/registrations`)
  return fetchAll()
}

export async function cancelRegistration(eventId) {
  await api.delete(`/events/${eventId}/registrations`)
  return fetchAll()
}

export async function cancelEvent(eventId) {
  await api.patch(`/events/${eventId}/cancel`)
  return fetchAll()
}

export async function setUserActive(user, active) {
  await api.patch(`/users/${user.id}`, { active })
  return fetchAll()
}

export async function markRead(_user, id) {
  await (id ? api.put(`/notifications/${id}/read`) : api.put('/notifications/read-all'))
  return fetchAll()
}

export async function deleteNotification(id) {
  await api.delete(`/notifications/${id}`)
  return fetchAll()
}

export async function joinClub(clubId) {
  await api.post(`/clubs/${clubId}/join`)
  return fetchAll()
}

export async function leaveClub(clubId) {
  await api.post(`/clubs/${clubId}/leave`)
  return fetchAll()
}

export async function requestPasswordReset(loginId) {
  await api.post('/auth/forgot-password', { loginId })
}

export async function fetchClasses(includeArchived = false) {
  const { data } = await api.get('/classes', { params: includeArchived ? { includeArchived: 'true' } : undefined })
  return data
}

export async function fetchClassStudents(classId) {
  const { data } = await api.get(`/classes/${classId}/students`)
  return data
}

export async function saveClass(record) {
  await (record.id ? api.put(`/classes/${record.id}`, record) : api.post('/classes', record))
  return fetchAll()
}

export async function removeClass(id) {
  const { data } = await api.delete(`/classes/${id}`)
  return { db: await fetchAll(), result: data }
}

export async function fetchStudentAttendance(params = {}) {
  const { data } = await api.get('/attendance/students', { params })
  return data
}

export async function submitStudentAttendance(payload) {
  const { data } = await api.post('/attendance/students', payload)
  return data
}

export async function fetchTeacherAttendance(params = {}) {
  const { data } = await api.get('/attendance/teachers', { params })
  return data
}

export async function submitTeacherAttendance(payload) {
  const { data } = await api.post('/attendance/teachers', payload)
  return data
}

export async function fetchHodAttendance(params = {}) {
  const { data } = await api.get('/attendance/hods', { params })
  return data
}

export async function submitHodAttendance(payload) {
  const { data } = await api.post('/attendance/hods', payload)
  return data
}

export async function fetchAttendanceSummary(params = {}) {
  const { data } = await api.get('/attendance/reports/summary', { params })
  return data
}

export async function fetchLeave(scope) {
  const { data } = await api.get('/leave/' + scope)
  return data
}

export async function submitLeave(fields) {
  await api.post('/leave', fields)
}

export async function updateLeave(id, action, fields = {}) {
  await api.patch('/leave/' + id + '/' + action, fields)
}

export async function fetchAttendanceLeave(date, classId) {
  const { data } = await api.get('/leave/attendance', { params: { date, classId } })
  return data
}
