import { CalendarDays, GraduationCap, Megaphone, Presentation, Shapes } from 'lucide-react'
import PageHeader from '../../components/PageHeader'
import StatCard from '../../components/StatCard'
import Panel from '../../components/Panel'
import EmptyState from '../../components/EmptyState'
import ChartCard from '../../components/ChartCard'
import { useAuth } from '../../features/auth/AuthContext'
import { useData } from '../../context/DataContext'
import { YEARS } from '../../data/constants'
import { departmentScope, deptCode, formatDate, isUpcoming, manageableAnnouncements } from '../../services/access'

export default function HodDashboard() {
  const { user } = useAuth()
  const { db } = useData()
  const students = departmentScope(db.students, user)
  const announcements = manageableAnnouncements(db, user)
  const upcoming = departmentScope(db.events, user).filter(isUpcoming).sort((a, b) => a.date.localeCompare(b.date))

  return (
    <>
      <PageHeader title={`Welcome, ${user.name}`} subtitle={user.departmentId ? `${deptCode(db, user.departmentId)} department overview` : 'No department is assigned to you yet'} />
      <div className="stats">
        <StatCard label="Total Students" value={students.length} icon={GraduationCap} to="/hod/students" />
        <StatCard label="Total Teachers" value={departmentScope(db.teachers, user).length} icon={Presentation} to="/hod/teachers" />
        <StatCard label="Total Announcements" value={announcements.length} icon={Megaphone} to="/hod/announcements" />
        <StatCard label="Total Clubs" value={departmentScope(db.clubs, user).length} icon={Shapes} to="/hod/clubs" />
        <StatCard label="Upcoming Events" value={upcoming.length} icon={CalendarDays} to="/hod/events" />
      </div>
      <div className="grid-2">
        <ChartCard title="Students by Year" labels={YEARS.map((y) => y.label)} values={YEARS.map((y) => students.filter((s) => s.year === y.value).length)} />
        <Panel title="Upcoming Events" to="/hod/events">
          {upcoming.length ? (
            <ul className="rows">
              {upcoming.slice(0, 4).map((e) => <li key={e.id}><img src={e.image} alt="" /><div><strong>{e.name}</strong><span>{formatDate(e.date)} · {e.venue}</span></div></li>)}
            </ul>
          ) : <EmptyState title="No upcoming events" />}
        </Panel>
        <Panel title="Recent Announcements" to="/hod/announcements" className="span-2">
          {announcements.length ? (
            <ul className="rows">
              {announcements.slice(0, 4).map((a) => <li key={a.id}><div><strong>{a.title}</strong><span>{a.authorName} · {formatDate(a.date)}</span></div></li>)}
            </ul>
          ) : <EmptyState />}
        </Panel>
      </div>
    </>
  )
}
