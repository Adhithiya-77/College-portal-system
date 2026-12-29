import { Building2, CalendarDays, GraduationCap, Megaphone, Presentation, UserCog } from 'lucide-react'
import PageHeader from '../../components/PageHeader'
import StatCard from '../../components/StatCard'
import ChartCard from '../../components/ChartCard'
import { useData } from '../../context/DataContext'
import { chartData } from './charts'

export default function AdminDashboard() {
  const { db } = useData()
  const c = chartData(db)
  return (
    <>
      <PageHeader title="Admin Dashboard" subtitle="College-wide overview" />
      <div className="stats stats-3">
        <StatCard label="Total Students" value={db.students.length} icon={GraduationCap} to="/admin/students" />
        <StatCard label="Total Teachers" value={db.teachers.length} icon={Presentation} to="/admin/teachers" />
        <StatCard label="Total HODs" value={db.hods.length} icon={UserCog} to="/admin/hods" />
        <StatCard label="Total Departments" value={db.departments.length} icon={Building2} to="/admin/departments" />
        <StatCard label="Total Announcements" value={db.announcements.length} icon={Megaphone} to="/admin/announcements" />
        <StatCard label="Total Events" value={db.events.length} icon={CalendarDays} to="/admin/events" />
      </div>
      <div className="grid-2">
        <ChartCard title="Students by Department" {...c.studentsByDept} />
        <ChartCard title="Teachers by Department" {...c.teachersByDept} color="#D6A43A" />
        <ChartCard title="User Distribution" type="doughnut" {...c.userDistribution} />
        <ChartCard title="Event Statistics" type="doughnut" {...c.eventStats} />
      </div>
    </>
  )
}
