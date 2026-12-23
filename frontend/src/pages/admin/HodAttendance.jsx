import { useEffect, useState } from 'react'
import { CalendarCheck, CheckCheck, CheckCircle2, ClipboardCheck, Percent, XCircle } from 'lucide-react'
import PageHeader from '../../components/PageHeader'
import Panel from '../../components/Panel'
import StatCard from '../../components/StatCard'
import DataTable from '../../components/DataTable'
import EmptyState from '../../components/EmptyState'
import ConfirmationDialog from '../../components/ConfirmationDialog'
import { useData } from '../../context/DataContext'
import { deptCode, formatDate, today } from '../../services/access'
import { fetchAttendanceSummary, fetchHodAttendance, submitHodAttendance } from '../../services/dataService'

export default function HodAttendance() {
  const { db, run } = useData()
  const [tab, setTab] = useState('mark')
  const [date, setDate] = useState(today)
  const [history, setHistory] = useState([])
  const [summary, setSummary] = useState({ totals: { workingDays: 0, presentDays: 0, absentDays: 0, percentage: 0 }, items: [] })
  const [filterDate, setFilterDate] = useState('')
  const [statuses, setStatuses] = useState({})
  const [confirming, setConfirming] = useState(false)
  const [loading, setLoading] = useState(true)

  const activeHods = db.hods.filter((h) => h.active && h.accountStatus !== 'inactive')

  const loadData = async () => {
    setLoading(true)
    try {
      const [hist, rep] = await Promise.all([fetchHodAttendance(), fetchAttendanceSummary({ type: 'hods' })])
      setHistory(hist)
      setSummary(rep)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  useEffect(() => {
    const init = {}
    for (const h of activeHods) init[h.id] = 'present'
    setStatuses(init)
  }, [db.hods.length, date])

  const existingForDate = history.filter((r) => r.attendanceDate === date)
  const alreadyMarkedIds = new Set(existingForDate.map((r) => r.userId))
  const unmarkedHods = activeHods.filter((h) => !alreadyMarkedIds.has(h.id))
  const filteredHistory = filterDate ? history.filter((r) => r.attendanceDate === filterDate) : history

  const markAllPresent = () => {
    const next = { ...statuses }
    for (const h of unmarkedHods) next[h.id] = 'present'
    setStatuses(next)
  }

  const submit = async () => {
    const records = unmarkedHods.map((h) => ({ hodId: h.id, status: statuses[h.id] || 'present' }))
    const ok = await run(async () => {
      await submitHodAttendance({ date, records })
      await loadData()
    }, `HOD attendance saved for ${formatDate(date)}`)
    if (ok) setConfirming(false)
  }

  return (
    <>
      <PageHeader title="HOD Attendance" subtitle="Mark daily attendance for Heads of Department" />

      <div className="tabs">
        <button className={tab === 'mark' ? 'active' : ''} onClick={() => setTab('mark')}>Mark Daily Attendance</button>
        <button className={tab === 'history' ? 'active' : ''} onClick={() => setTab('history')}>Attendance History</button>
        <button className={tab === 'summary' ? 'active' : ''} onClick={() => setTab('summary')}>Attendance Summary</button>
      </div>

      {tab === 'mark' ? (
        <Panel title={`HOD Attendance · ${formatDate(date)}`}>
          <div className="toolbar" style={{ alignItems: 'center' }}>
            <div className="field" style={{ maxWidth: 200 }}>
              <label htmlFor="h-att-date">Date</label>
              <input id="h-att-date" type="date" max={today()} value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
            {unmarkedHods.length > 0 && (
              <div className="actions" style={{ marginLeft: 'auto' }}>
                <button type="button" className="btn" onClick={markAllPresent}><CheckCheck size={16} />Mark All Present</button>
                <button type="button" className="btn btn-gold" onClick={() => setConfirming(true)}>
                  <ClipboardCheck size={16} />Submit Attendance
                </button>
              </div>
            )}
          </div>

          {!activeHods.length ? (
            <EmptyState title="No active HOD accounts found" />
          ) : unmarkedHods.length === 0 ? (
            <div className="badge badge-green" style={{ display: 'block', padding: 12 }}>
              Attendance for all active HODs has already been recorded for {formatDate(date)}.
            </div>
          ) : (
            <DataTable
              rows={unmarkedHods}
              pageSize={20}
              columns={[
                { key: 'name', label: 'HOD', render: (h) => <strong>{h.name}</strong> },
                { key: 'emp', label: 'Employee ID', render: (h) => h.employeeId },
                { key: 'dept', label: 'Department', render: (h) => (h.departmentId ? deptCode(db, h.departmentId) : 'Unassigned') },
                {
                  key: 'status',
                  label: 'Status',
                  render: (h) => (
                    <div className="actions">
                      <button
                        type="button"
                        className={`btn btn-sm ${statuses[h.id] === 'present' ? 'btn-gold' : ''}`}
                        onClick={() => setStatuses((s) => ({ ...s, [h.id]: 'present' }))}
                      >
                        Present
                      </button>
                      <button
                        type="button"
                        className={`btn btn-sm ${statuses[h.id] === 'absent' ? 'btn-danger' : 'btn-danger-outline'}`}
                        onClick={() => setStatuses((s) => ({ ...s, [h.id]: 'absent' }))}
                      >
                        Absent
                      </button>
                    </div>
                  ),
                },
              ]}
            />
          )}
        </Panel>
      ) : tab === 'history' ? (
        <>
          <div className="toolbar">
            <div className="field" style={{ maxWidth: 200 }}>
              <label htmlFor="h-hist-date">Filter by date</label>
              <input id="h-hist-date" type="date" value={filterDate} onChange={(e) => setFilterDate(e.target.value)} />
            </div>
            {filterDate && <button className="btn" onClick={() => setFilterDate('')}>Clear date</button>}
          </div>
          <DataTable
            rows={loading ? [] : filteredHistory}
            emptyTitle={loading ? 'Loading attendance history…' : 'No HOD attendance records yet'}
            columns={[
              { key: 'date', label: 'Date', render: (r) => formatDate(r.attendanceDate) },
              { key: 'name', label: 'HOD', render: (r) => <strong>{r.hodName}</strong> },
              { key: 'emp', label: 'Employee ID', render: (r) => r.employeeId },
              { key: 'dept', label: 'Department', render: (r) => (r.departmentId ? deptCode(db, r.departmentId) : 'Unassigned') },
              {
                key: 'status',
                label: 'Status',
                render: (r) => (
                  <span className={`badge ${r.status === 'present' ? 'badge-green' : 'badge-red'}`}>
                    {r.status === 'present' ? 'Present' : 'Absent'}
                  </span>
                ),
              },
              { key: 'markedBy', label: 'Marked By', render: (r) => r.markedByName || 'Admin' },
            ]}
          />
        </>
      ) : (
        <>
          <div className="stats">
            <StatCard label="Recorded Entries" value={summary.totals.workingDays} icon={CalendarCheck} />
            <StatCard label="Present" value={summary.totals.presentDays} icon={CheckCircle2} />
            <StatCard label="Absent" value={summary.totals.absentDays} icon={XCircle} />
            <StatCard label="Overall Percentage" value={`${summary.totals.percentage}%`} icon={Percent} />
          </div>
          <DataTable
            rows={summary.items}
            emptyTitle="No HOD attendance summary yet"
            columns={[
              { key: 'name', label: 'HOD', render: (r) => <strong>{r.name}</strong> },
              { key: 'id', label: 'Employee ID', render: (r) => r.loginId },
              { key: 'dept', label: 'Department', render: (r) => (r.departmentId ? deptCode(db, r.departmentId) : 'Unassigned') },
              { key: 'days', label: 'Working Days', render: (r) => r.workingDays },
              { key: 'present', label: 'Present', render: (r) => r.presentDays },
              { key: 'absent', label: 'Absent', render: (r) => r.absentDays },
              { key: 'pct', label: 'Percentage', render: (r) => <span className={`badge ${r.percentage >= 75 ? 'badge-green' : 'badge-red'}`}>{r.percentage}%</span> },
            ]}
          />
        </>
      )}

      {confirming && (
        <ConfirmationDialog
          title="Submit HOD Attendance"
          confirmLabel="Submit"
          message={`Submit attendance for ${unmarkedHods.length} HOD(s) on ${formatDate(date)}?`}
          onConfirm={submit}
          onClose={() => setConfirming(false)}
        />
      )}
    </>
  )
}
