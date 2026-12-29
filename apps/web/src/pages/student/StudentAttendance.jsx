import { useEffect, useState } from 'react'
import { CalendarCheck, CheckCircle2, Percent, XCircle } from 'lucide-react'
import { LeaveBadge, LeaveTotals } from '../../components/AttendanceLeave'
import PageHeader from '../../components/PageHeader'
import StatCard from '../../components/StatCard'
import DataTable from '../../components/DataTable'
import { formatDate } from '../../services/access'
import { fetchAttendanceSummary, fetchStudentAttendance } from '../../services/dataService'

export default function StudentAttendance() {
  const [summary, setSummary] = useState({ workingDays: 0, presentDays: 0, absentDays: 0, percentage: 0 })
  const [history, setHistory] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    Promise.all([fetchAttendanceSummary({ type: 'students' }), fetchStudentAttendance()])
      .then(([rep, hist]) => {
        if (cancelled) return
        setSummary(rep?.totals || { workingDays: 0, presentDays: 0, absentDays: 0, percentage: 0 })
        setHistory(Array.isArray(hist) ? hist : [])
      })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [])

  return (
    <>
      <PageHeader title="My Attendance" subtitle="Daily attendance summary based on recorded working days" />

      <div className="stats">
        <StatCard label="Total Working Days" value={summary.workingDays} icon={CalendarCheck} />
        <StatCard label="Days Present" value={summary.presentDays} icon={CheckCircle2} />
        <StatCard label="Days Absent" value={summary.absentDays} icon={XCircle} />
        <StatCard label="Attendance Percentage" value={`${summary.percentage}%`} icon={Percent} />
      </div>

      <LeaveTotals totals={summary} />
      <DataTable
        rows={loading ? [] : history}
        emptyTitle={loading ? 'Loading attendance…' : 'No attendance records yet'}
        columns={[
          { key: 'date', label: 'Date', render: (r) => formatDate(r.attendanceDate) },
          { key: 'leave', label: 'Leave', render: (r) => <LeaveBadge indicator={r.indicator} /> },
          { key: 'cls', label: 'Class', render: (r) => r.className || '—' },
          {
            key: 'status',
            label: 'Status',
            render: (r) => (
              <span className={`badge ${r.status === 'present' ? 'badge-green' : 'badge-red'}`}>
                {r.status === 'present' ? 'Present' : 'Absent'}
              </span>
            ),
          },
          {
            key: 'markedBy',
            label: 'Marked By',
            render: (r) => `${r.markedByName} (${r.markedByRole === 'co_advisor' ? 'Co-Advisor' : 'Advisor'})`,
          },
        ]}
      />
    </>
  )
}
