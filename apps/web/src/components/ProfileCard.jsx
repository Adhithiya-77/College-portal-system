import { useData } from '../context/DataContext'
import { deptCode, yearLabel } from '../services/access'
import { ROLES } from '../data/constants'

export const initialsOf = (name) =>
  name.replace(/^(Dr\.|Prof\.|Mr\.|Ms\.) /, '').split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase()

export default function ProfileCard({ user }) {
  const { db } = useData()
  const rows = [
    ['Name', user.name],
    [{ student: 'Student Register Number', teacher: 'Faculty ID', hod: 'HOD ID', admin: 'Admin ID' }[user.role], user.loginId],
    ['Department', user.role === 'admin' ? 'College administration' : user.departmentId ? deptCode(db, user.departmentId) : 'Not assigned'],
    ...(user.role === 'student' ? [['Year', yearLabel(user.year)], ['Section', user.section]] : [['Designation', user.designation]]),
    ['Email', user.email],
    ['Phone', user.phone],
  ]
  return (
    <div className="card profile">
      <div className="profile-head">
        <span className="avatar avatar-lg">{initialsOf(user.name)}</span>
        <div>
          <h2>{user.name}</h2>
          <span className="badge badge-gold">{ROLES[user.role]}</span>
        </div>
      </div>
      <dl>
        {rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v || '—'}</dd></div>)}
      </dl>
    </div>
  )
}
