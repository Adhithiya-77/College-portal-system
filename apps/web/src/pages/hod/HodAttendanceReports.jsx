import { useEffect, useState } from 'react'
import { CalendarCheck, CheckCircle2, Percent, XCircle } from 'lucide-react'
import { LeaveTotals } from '../../components/AttendanceLeave'
import PageHeader from '../../components/PageHeader'
import StatCard from '../../components/StatCard'
import FilterDropdown from '../../components/FilterDropdown'
import DataTable from '../../components/DataTable'
import { useAuth } from '../../features/auth/AuthContext'
import { useData } from '../../context/DataContext'
import { deptCode } from '../../services/access'
import { fetchAttendanceSummary, fetchClasses } from '../../services/dataService'

export default function HodAttendanceReports() {
  const { user } = useAuth()
  const { db } = useData()
  const [type, setType] = useState('students')
  const [classId, setClassId] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [classes, setClasses] = useState([])
  const [report, setReport] = useState({ totals: { workingDays: 0, presentDays: 0, absentDays: 0, percentage: 0 }, items: [] })
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetchClasses(true).then(setClasses).catch(() => {})
  }, [])

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    fetchAttendanceSummary({ type, ...(type === 'students' && classId ? { classId } : {}), ...(from ? { from } : {}), ...(to ? { to } : {}) })
      .then((res) => { if (!cancelled) setReport(res) })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [type, classId, from, to])

  return (
    <>
      <PageHeader title="Attendance Reports" subtitle={`${deptCode(db, user.departmentId)} attendance summaries`} />

      <div className="tabs">
        <button className={type === 'students' ? 'active' : ''} onClick={() => setType('students')}>Student Attendance</button>
        <button className={type === 'teachers' ? 'active' : ''} onClick={() => setType('teachers')}>Teacher Attendance</button>
      </div>

      <div className="toolbar">
        {type === 'students' && (
          <FilterDropdown
            label="Class"
            value={classId}
            onChange={setClassId}
            options={classes.map((c) => ({ value: c.id, label: `${c.name}${c.status === 'archived' ? ' (Archived)' : ''}` }))}
          />
        )}
        <div className="field" style={{ maxWidth: 180 }}>
          <label htmlFor="r-from">From</label>
          <input id="r-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </div>
        <div className="field" style={{ maxWidth: 180 }}>
          <label htmlFor="r-to">To</label>
          <input id="r-to" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
      </div>

      <div className="stats">
        <StatCard label="Recorded Entries" value={report.totals.workingDays} icon={CalendarCheck} />
        <StatCard label="Present" value={report.totals.presentDays} icon={CheckCircle2} />
        <StatCard label="Absent" value={report.totals.absentDays} icon={XCircle} />
        <StatCard label="Overall Percentage" value={`${report.totals.percentage}%`} icon={Percent} />
      </div>

      <LeaveTotals totals={report.totals} />
      <DataTable
        rows={loading ? [] : report.items}
        emptyTitle={loading ? 'Loading report…' : 'No recorded attendance data yet'}
        columns={[
          { key: 'name', label: 'Name', render: (r) => <strong>{r.name}</strong> },
          { key: 'id', label: type === 'students' ? 'Register No.' : 'Employee ID', render: (r) => r.loginId },
          ...(type === 'students' ? [{ key: 'cls', label: 'Class', render: (r) => r.className || '—' }] : []),
          { key: 'days', label: 'Working Days', render: (r) => r.workingDays },
          { key: 'present', label: 'Present', render: (r) => r.presentDays },
          { key: 'absent', label: 'Absent', render: (r) => r.absentDays },
          { key: 'approvedLeaveDays', label: 'Approved Leave' },
          { key: 'onDutyDays', label: 'On Duty' },
          { key: 'pct', label: 'Percentage', render: (r) => <span className={`badge ${r.percentage >= 75 ? 'badge-green' : 'badge-red'}`}>{r.percentage}%</span> },
        ]}
      />
    </>
  )
}
