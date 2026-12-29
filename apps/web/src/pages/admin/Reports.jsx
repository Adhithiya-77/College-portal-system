import { CalendarCheck, Download, Shapes, UserCheck } from 'lucide-react'
import PageHeader from '../../components/PageHeader'
import StatCard from '../../components/StatCard'
import ChartCard from '../../components/ChartCard'
import DataTable from '../../components/DataTable'
import { useData } from '../../context/DataContext'
import { YEARS } from '../../data/constants'
import { allUsers } from '../../services/access'
import { chartData } from './charts'

export default function Reports() {
  const { db } = useData()
  const c = chartData(db)
  const rows = db.departments.map((d) => {
    const of = (list) => list.filter((r) => r.departmentId === d.id)
    const ids = new Set(of(db.students).map((s) => s.id))
    return {
      id: d.id, code: d.code,
      students: ids.size,
      teachers: of(db.teachers).length,
      clubs: of(db.clubs).length,
      events: of(db.events).length,
      registrations: db.registrations.filter((r) => ids.has(r.studentId)).length,
      announcements: of(db.announcements).length,
    }
  })
  const columns = [['code', 'Department'], ['students', 'Students'], ['teachers', 'Teachers'], ['clubs', 'Clubs'], ['events', 'Events'], ['registrations', 'Registrations'], ['announcements', 'Announcements']]
    .map(([key, label]) => ({ key, label }))

  const exportCsv = () => {
    const quote = (v) => `"${String(v).replace(/"/g, '""').replace(/^[=+\-@]/, "'$&")}"`
    const csv = [columns.map((col) => quote(col.label)), ...rows.map((r) => columns.map((col) => quote(r[col.key])))].map((l) => l.join(',')).join('\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
    const link = Object.assign(document.createElement('a'), { href: url, download: 'department-report.csv' })
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  return (
    <>
      <PageHeader title="Reports" subtitle="Analytics from current records">
        <button className="btn btn-gold" onClick={exportCsv}><Download size={16} />Export CSV</button>
      </PageHeader>
      <div className="stats">
        <StatCard label="Active Users" value={allUsers(db).filter((u) => u.active).length} icon={UserCheck} />
        <StatCard label="Event Registrations" value={db.registrations.length} icon={CalendarCheck} />
        <StatCard label="Clubs" value={db.clubs.length} icon={Shapes} />
      </div>
      <div className="grid-2">
        <ChartCard title="Registrations by Department" labels={rows.map((r) => r.code)} values={rows.map((r) => r.registrations)} />
        <ChartCard title="Students by Year" color="#D6A43A" labels={YEARS.map((y) => y.label)} values={YEARS.map((y) => db.students.filter((s) => s.year === y.value).length)} />
        <ChartCard title="Registrations per Event" labels={db.events.map((e) => (e.name.length > 16 ? `${e.name.slice(0, 15)}…` : e.name))} values={db.events.map((e) => db.registrations.filter((r) => r.eventId === e.id).length)} />
        <ChartCard title="Event Status" type="doughnut" {...c.eventStats} />
      </div>
      <h2 className="section-title">Department summary</h2>
      <DataTable rows={rows} columns={columns} />
    </>
  )
}
