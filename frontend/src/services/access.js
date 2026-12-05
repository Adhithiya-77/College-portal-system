// Who can see what. Frontend demonstration only: the backend must enforce these rules.
import { ROLES, YEARS } from '../data/constants'

export const today = () => {
  const d = new Date()
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

export const formatDate = (iso) =>
  iso ? new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'

export const formatTime = (t) =>
  t ? new Date(`2000-01-01T${t}`).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }) : '—'

export const yearLabel = (y) => YEARS.find((x) => x.value === y)?.label || '—'

export const deptCode = (db, id) => db.departments.find((d) => d.id === id)?.code || (id ? 'Unknown' : 'College-wide')

export function allUsers(db) {
  const map = (list, role, key) => list.map((r) => ({ ...r, role, loginId: r[key] }))
  return [
    ...map(db.students, 'student', 'registerNo'),
    ...map(db.teachers, 'teacher', 'employeeId'),
    ...map(db.hods, 'hod', 'employeeId'),
    ...map(db.admins, 'admin', 'adminId'),
  ]
}

// Is `user` part of the audience described by `t`?
export function matchesTarget(t, user) {
  if (t.userId) return t.userId === user.id
  const inDept = !t.departmentId || t.departmentId === user.departmentId
  switch (t.type) {
    case 'college': return true
    case 'department': return t.departmentId === user.departmentId
    case 'year': return user.role === 'student' && inDept && user.year === t.year
    case 'section': return user.role === 'student' && inDept && user.year === t.year && user.section === t.section
    case 'role': return user.role === t.role && inDept
    default: return false
  }
}

export function audienceLabel(db, t) {
  const dept = t.departmentId ? deptCode(db, t.departmentId) : 'All departments'
  switch (t.type) {
    case 'college': return 'Entire College'
    case 'department': return `${dept} Department`
    case 'year': return `${dept} · ${yearLabel(t.year)}`
    case 'section': return `${dept} · ${yearLabel(t.year)} ${t.section}`
    case 'role': return `${ROLES[t.role]}s · ${dept}`
    default: return '—'
  }
}

const newest = (a, b) => b.date.localeCompare(a.date)

export const visibleAnnouncements = (db, user) =>
  db.announcements
    .filter((a) => user.role === 'admin' || a.authorId === user.id || matchesTarget(a.target, user))
    .sort(newest)

// Records the user may create, edit or delete.
export const manageableAnnouncements = (db, user) =>
  db.announcements
    .filter((a) =>
      user.role === 'admin' ||
      (user.role === 'hod' && user.departmentId && a.departmentId === user.departmentId) ||
      (user.role === 'teacher' && a.authorId === user.id))
    .sort(newest)

// Admin sees everything; everyone else only their own department.
export const departmentScope = (list, user) =>
  user.role === 'admin' ? list : list.filter((r) => user.departmentId && r.departmentId === user.departmentId)

// College-wide items plus the user's department.
export const openTo = (list, user) =>
  list.filter((r) => user.role === 'admin' || !r.departmentId || r.departmentId === user.departmentId)

export const isUpcoming = (e) => e.status !== 'cancelled' && e.date >= today()

export const myNotifications = (db, user) =>
  db.notifications.filter((x) => matchesTarget(x.target, user) || (user.role === 'admin' && x.target.type === 'college')).sort(newest)

export const unreadCount = (db, user) => myNotifications(db, user).filter((x) => !x.readBy.includes(user.id)).length
