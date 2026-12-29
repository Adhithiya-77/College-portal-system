import { useEffect, useState } from 'react'
import { LeaveBadge, useAttendanceLeave } from '../../components/AttendanceLeave'
import PageHeader from '../../components/PageHeader'
import Panel from '../../components/Panel'
import DataTable from '../../components/DataTable'
import EmptyState from '../../components/EmptyState'
import ConfirmationDialog from '../../components/ConfirmationDialog'
import { useAuth } from '../../features/auth/AuthContext'
import { useData } from '../../context/DataContext'
import { formatDate, today } from '../../services/access'
import { fetchTeacherAttendance, submitTeacherAttendance } from '../../services/dataService'

export default function TeacherAttendance() {
  const { user } = useAuth()
  const { db, run } = useData()
  const [tab, setTab] = useState('mark')
  const [date, setDate] = useState(today)
  const [history, setHistory] = useState([])
  const [filterDate, setFilterDate] = useState('')
  const [confirming, setConfirming] = useState(false)
  const [loading, setLoading] = useState(true)

  const deptTeachers = db.teachers.filter(
    (t) => t.active && t.accountStatus !== 'inactive' && t.departmentId === user.departmentId,
  )

  const loadHistory = async () => {
    setLoading(true)
    try {
      const list = await fetchTeacherAttendance()
      setHistory(list)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadHistory()
  }, [])

  const existingForDate = history.filter((r) => r.attendanceDate === date)
  const alreadyMarkedIds = new Set(existingForDate.map((r) => r.userId))
  const unmarkedTeachers = deptTeachers.filter((t) => !alreadyMarkedIds.has(t.id))
  const filteredHistory = filterDate ? history.filter((r) => r.attendanceDate === filterDate) : history

  const leave = useAttendanceLeave(date, undefined, unmarkedTeachers)

  const submit = async () => {
    const records = unmarkedTeachers.map((t) => ({ teacherId: t.id, ...leave.record(t.id) }))
    const ok = await run(async () => {
      await submitTeacherAttendance({ date, records })
      await loadHistory()
    }, `Teacher attendance saved for ${formatDate(date)}`)
    if (ok) setConfirming(false)
    else leave.refresh()
  }

  return (
    <>
      <PageHeader title="Teacher Attendance" subtitle="Mark daily attendance for faculty in your department" />

      <div className="tabs">
        <button className={tab === 'mark' ? 'active' : ''} onClick={() => setTab('mark')}>Mark Daily Attendance</button>
        <button className={tab === 'history' ? 'active' : ''} onClick={() => setTab('history')}>Attendance History</button>
      </div>

      {tab === 'mark' ? (
        <Panel title={`Attendance for ${formatDate(date)}`}>
          <div className="toolbar" style={{ alignItems: 'center' }}>
            <div className="field" style={{ maxWidth: 200 }}>
              <label htmlFor="t-att-date">Date</label>
              <input id="t-att-date" type="date" max={today()} value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
            {unmarkedTeachers.length > 0 && leave.controls(loading, () => setConfirming(true))}
          </div>

          {!deptTeachers.length ? (
            <EmptyState title="No active teachers in your department" />
          ) : unmarkedTeachers.length === 0 ? (
            <div className="badge badge-green" style={{ display: 'block', padding: 12 }}>
              Attendance for all department teachers has already been recorded for {formatDate(date)}.
            </div>
          ) : (
            <DataTable
              rows={unmarkedTeachers}
              pageSize={20}
              columns={[
                { key: 'name', label: 'Teacher', render: (t) => <><strong>{t.name}</strong><LeaveBadge indicator={leave.indicator(t.id)} /></> },
                { key: 'emp', label: 'Employee ID', render: (t) => t.employeeId },
                { key: 'desig', label: 'Designation', render: (t) => t.designation },
                { key: 'status', label: 'Status', render: (t) => leave.buttons(t.id) },
              ]}
            />
          )}
        </Panel>
      ) : (
        <>
          <div className="toolbar">
            <div className="field" style={{ maxWidth: 200 }}>
              <label htmlFor="t-hist-date">Filter by date</label>
              <input id="t-hist-date" type="date" value={filterDate} onChange={(e) => setFilterDate(e.target.value)} />
            </div>
            {filterDate && <button className="btn" onClick={() => setFilterDate('')}>Clear date</button>}
          </div>
          <DataTable
            rows={loading ? [] : filteredHistory}
            emptyTitle={loading ? 'Loading attendance history…' : 'No teacher attendance records yet'}
            columns={[
              { key: 'date', label: 'Date', render: (r) => formatDate(r.attendanceDate) },
              { key: 'name', label: 'Teacher', render: (r) => <><strong>{r.teacherName}</strong><LeaveBadge indicator={r.indicator} /></> },
              { key: 'emp', label: 'Employee ID', render: (r) => r.employeeId },
              {
                key: 'status',
                label: 'Status',
                render: (r) => (
                  <span className={`badge ${r.status === 'present' ? 'badge-green' : 'badge-red'}`}>
                    {r.status === 'present' ? 'Present' : 'Absent'}
                  </span>
                ),
              },
              { key: 'markedBy', label: 'Marked By', render: (r) => r.markedByName || '—' },
            ]}
          />
        </>
      )}

      {confirming && (
        <ConfirmationDialog
          title="Submit Teacher Attendance"
          confirmLabel="Submit"
          message={`Submit attendance for ${unmarkedTeachers.length} teacher(s) on ${formatDate(date)}? Duplicate submissions for the same date are blocked.`}
          onConfirm={submit}
          onClose={() => setConfirming(false)}
        />
      )}
    </>
  )
}
