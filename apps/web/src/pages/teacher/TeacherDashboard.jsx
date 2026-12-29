import { GraduationCap, Megaphone } from 'lucide-react'
import PageHeader from '../../components/PageHeader'
import StatCard from '../../components/StatCard'
import Panel from '../../components/Panel'
import EmptyState from '../../components/EmptyState'
import { useAuth } from '../../features/auth/AuthContext'
import { useData } from '../../context/DataContext'
import { departmentScope, formatDate, visibleAnnouncements, yearLabel } from '../../services/access'

export default function TeacherDashboard() {
  const { user } = useAuth()
  const { db } = useData()
  const students = departmentScope(db.students, user)
  const recent = [...students].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 5)
  const activities = departmentScope(db.activities, user).slice(0, 6)

  return (
    <>
      <PageHeader title={`Welcome, ${user.name}`} subtitle="Your department at a glance" />
      <div className="stats">
        <StatCard label="Total Department Students" value={students.length} icon={GraduationCap} to="/teacher/students" />
        <StatCard label="Total Announcements" value={visibleAnnouncements(db, user).length} icon={Megaphone} to="/teacher/announcements" />
      </div>
      <div className="grid-2">
        <Panel title="Recent Student Additions" to="/teacher/students">
          {recent.length ? (
            <ul className="rows">
              {recent.map((s) => <li key={s.id}><div><strong>{s.name}</strong><span>{s.registerNo} · {yearLabel(s.year)} {s.section} · added {formatDate(s.createdAt)}</span></div></li>)}
            </ul>
          ) : <EmptyState />}
        </Panel>
        <Panel title="Recent Activities">
          {activities.length ? (
            <ul className="rows">
              {activities.map((a) => <li key={a.id}><div><strong>{a.text}</strong><span>{formatDate(a.date)}</span></div></li>)}
            </ul>
          ) : <EmptyState />}
        </Panel>
      </div>
    </>
  )
}
