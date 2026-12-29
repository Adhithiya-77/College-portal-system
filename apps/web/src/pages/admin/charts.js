import { ROLES } from '../../data/constants'
import { allUsers, today } from '../../services/access'

// Chart series derived from the live records.
export function chartData(db) {
  const codes = db.departments.map((d) => d.code)
  const perDept = (list) => db.departments.map((d) => list.filter((r) => r.departmentId === d.id).length)
  const users = allUsers(db)
  return {
    studentsByDept: { labels: codes, values: perDept(db.students) },
    teachersByDept: { labels: codes, values: perDept(db.teachers) },
    userDistribution: { labels: Object.values(ROLES), values: Object.keys(ROLES).map((r) => users.filter((u) => u.role === r).length) },
    eventStats: {
      labels: ['Upcoming', 'Completed', 'Cancelled'],
      values: [
        db.events.filter((e) => e.status !== 'cancelled' && e.date >= today()).length,
        db.events.filter((e) => e.status !== 'cancelled' && e.date < today()).length,
        db.events.filter((e) => e.status === 'cancelled').length,
      ],
    },
  }
}
