import { useEffect, useState } from 'react'
import { CheckCheck, ClipboardCheck, Users } from 'lucide-react'
import PageHeader from '../../components/PageHeader'
import Panel from '../../components/Panel'
import DataTable from '../../components/DataTable'
import EmptyState from '../../components/EmptyState'
import FilterDropdown from '../../components/FilterDropdown'
import ConfirmationDialog from '../../components/ConfirmationDialog'
import { useAuth } from '../../context/AuthContext'
import { useData } from '../../context/DataContext'
import { formatDate, today, yearLabel } from '../../services/access'
import {
  fetchClasses,
  fetchClassStudents,
  fetchStudentAttendance,
  fetchTeacherAttendance,
  submitStudentAttendance,
} from '../../services/dataService'

export default function TeacherClassAttendance() {
  const { user } = useAuth()
  const { run } = useData()
  const [tab, setTab] = useState('mark')
  const [classes, setClasses] = useState([])
  const [selectedClassId, setSelectedClassId] = useState('')
  const [students, setStudents] = useState([])
  const [history, setHistory] = useState([])
  const [myAttendance, setMyAttendance] = useState([])
  const [date, setDate] = useState(today)
  const [filterDate, setFilterDate] = useState('')
  const [statuses, setStatuses] = useState({})
  const [confirming, setConfirming] = useState(false)
  const [loading, setLoading] = useState(true)

  const activeClass = classes.find((c) => c.id === selectedClassId) || classes[0] || null
  const roleInClass = activeClass
    ? activeClass.advisorId === user.id
      ? 'Class Advisor'
      : 'Co-Advisor'
    : ''

  const loadAll = async (targetClassId) => {
    setLoading(true)
    try {
      const clsList = await fetchClasses(false)
      setClasses(clsList)
      const chosenId = targetClassId || selectedClassId || clsList[0]?.id || ''
      if (chosenId) {
        setSelectedClassId(chosenId)
        const [stuList, attList] = await Promise.all([
          fetchClassStudents(chosenId),
          fetchStudentAttendance({ classId: chosenId }),
        ])
        setStudents(stuList)
        setHistory(attList)
        const init = {}
        for (const s of stuList) init[s.id] = 'present'
        setStatuses(init)
      }
      const own = await fetchTeacherAttendance()
      setMyAttendance(own)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadAll()
  }, [])

  const onSelectClass = (id) => {
    setSelectedClassId(id)
    loadAll(id)
  }

  const existingForDate = history.filter((r) => r.attendanceDate === date)
  const alreadyMarkedIds = new Set(existingForDate.map((r) => r.userId))
  const unmarkedStudents = students.filter((s) => !alreadyMarkedIds.has(s.id))
  const filteredHistory = filterDate ? history.filter((r) => r.attendanceDate === filterDate) : history

  const markAllPresent = () => {
    const next = { ...statuses }
    for (const s of unmarkedStudents) next[s.id] = 'present'
    setStatuses(next)
  }

  const submit = async () => {
    const records = unmarkedStudents.map((s) => ({ studentId: s.id, status: statuses[s.id] || 'present' }))
    const ok = await run(async () => {
      await submitStudentAttendance({ classId: activeClass.id, date, records })
      await loadAll(activeClass.id)
    }, `Attendance saved for ${activeClass.name} on ${formatDate(date)}`)
    if (ok) setConfirming(false)
  }

  return (
    <>
      <PageHeader
        title="My Assigned Class & Attendance"
        subtitle={activeClass ? `${activeClass.name} (${yearLabel(activeClass.year)} ${activeClass.section}) · Role: ${roleInClass}` : 'Class Advisor / Co-Advisor portal'}
      >
        {classes.length > 1 && (
          <FilterDropdown
            label="Class"
            value={activeClass?.id || ''}
            onChange={onSelectClass}
            options={classes.map((c) => ({ value: c.id, label: c.name }))}
          />
        )}
      </PageHeader>

      <div className="tabs">
        <button className={tab === 'mark' ? 'active' : ''} onClick={() => setTab('mark')}>Student Daily Attendance</button>
        <button className={tab === 'history' ? 'active' : ''} onClick={() => setTab('history')}>Attendance History</button>
        <button className={tab === 'mine' ? 'active' : ''} onClick={() => setTab('mine')}>My Attendance</button>
      </div>

      {tab !== 'mine' && !loading && !activeClass ? (
        <div className="card">
          <EmptyState title="No class assigned" hint="You are not currently assigned as Advisor or Co-Advisor for any active class." />
        </div>
      ) : tab === 'mark' && activeClass ? (
        <Panel title={`${activeClass.name} · ${formatDate(date)}`}>
          <p className="muted" style={{ marginTop: 0 }}>
            <Users size={14} /> {students.length} student(s) · Advisor: {activeClass.advisorName} · Co-Advisor: {activeClass.coAdvisorName}
          </p>
          <div className="toolbar" style={{ alignItems: 'center' }}>
            <div className="field" style={{ maxWidth: 200 }}>
              <label htmlFor="s-att-date">Date</label>
              <input id="s-att-date" type="date" max={today()} value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
            {unmarkedStudents.length > 0 && (
              <div className="actions" style={{ marginLeft: 'auto' }}>
                <button type="button" className="btn" onClick={markAllPresent}><CheckCheck size={16} />Mark All Present</button>
                <button type="button" className="btn btn-gold" onClick={() => setConfirming(true)}>
                  <ClipboardCheck size={16} />Submit Attendance
                </button>
              </div>
            )}
          </div>

          {!students.length ? (
            <EmptyState title="No students in this class" />
          ) : unmarkedStudents.length === 0 ? (
            <div className="badge badge-green" style={{ display: 'block', padding: 12 }}>
              Attendance for {activeClass.name} has already been submitted for {formatDate(date)}.
            </div>
          ) : (
            <DataTable
              rows={unmarkedStudents}
              pageSize={30}
              columns={[
                { key: 'reg', label: 'Register No.', render: (s) => s.registerNo },
                { key: 'name', label: 'Student Name', render: (s) => <strong>{s.name}</strong> },
                {
                  key: 'status',
                  label: 'Status',
                  render: (s) => (
                    <div className="actions">
                      <button
                        type="button"
                        className={`btn btn-sm ${statuses[s.id] === 'present' ? 'btn-gold' : ''}`}
                        onClick={() => setStatuses((prev) => ({ ...prev, [s.id]: 'present' }))}
                      >
                        Present
                      </button>
                      <button
                        type="button"
                        className={`btn btn-sm ${statuses[s.id] === 'absent' ? 'btn-danger' : 'btn-danger-outline'}`}
                        onClick={() => setStatuses((prev) => ({ ...prev, [s.id]: 'absent' }))}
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
      ) : tab === 'history' && activeClass ? (
        <>
          <div className="toolbar">
            <div className="field" style={{ maxWidth: 200 }}>
              <label htmlFor="s-hist-date">Filter by date</label>
              <input id="s-hist-date" type="date" value={filterDate} onChange={(e) => setFilterDate(e.target.value)} />
            </div>
            {filterDate && <button className="btn" onClick={() => setFilterDate('')}>Clear date</button>}
          </div>
          <DataTable
            rows={filteredHistory}
            emptyTitle="No attendance history yet"
            columns={[
              { key: 'date', label: 'Date', render: (r) => formatDate(r.attendanceDate) },
              { key: 'reg', label: 'Register No.', render: (r) => r.registerNo },
              { key: 'name', label: 'Student', render: (r) => <strong>{r.studentName}</strong> },
              {
                key: 'status',
                label: 'Status',
                render: (r) => (
                  <span className={`badge ${r.status === 'present' ? 'badge-green' : 'badge-red'}`}>
                    {r.status === 'present' ? 'Present' : 'Absent'}
                  </span>
                ),
              },
              { key: 'markedBy', label: 'Marked By', render: (r) => `${r.markedByName} (${r.markedByRole === 'co_advisor' ? 'Co-Advisor' : 'Advisor'})` },
            ]}
          />
        </>
      ) : (
        <DataTable
          rows={myAttendance}
          emptyTitle="No personal attendance records yet"
          columns={[
            { key: 'date', label: 'Date', render: (r) => formatDate(r.attendanceDate) },
            {
              key: 'status',
              label: 'Status',
              render: (r) => (
                <span className={`badge ${r.status === 'present' ? 'badge-green' : 'badge-red'}`}>
                  {r.status === 'present' ? 'Present' : 'Absent'}
                </span>
              ),
            },
            { key: 'markedBy', label: 'Marked By', render: (r) => r.markedByName || 'HOD' },
          ]}
        />
      )}

      {confirming && activeClass && (
        <ConfirmationDialog
          title="Submit Student Attendance"
          confirmLabel="Submit"
          message={`Submit attendance for ${unmarkedStudents.length} student(s) in ${activeClass.name} on ${formatDate(date)}?`}
          onConfirm={submit}
          onClose={() => setConfirming(false)}
        />
      )}
    </>
  )
}
