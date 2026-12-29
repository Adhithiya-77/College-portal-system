import { useEffect, useState } from 'react'
import { CalendarDays, CheckCircle2, Clock, Plus, RefreshCw, XCircle } from 'lucide-react'
import PageHeader from '../components/PageHeader'
import LoadingSpinner from '../components/LoadingSpinner'
import StatCard from '../components/StatCard'
import DataTable from '../components/DataTable'
import SearchBar from '../components/SearchBar'
import FilterDropdown from '../components/FilterDropdown'
import FormInput from '../components/FormInput'
import ConfirmationDialog from '../components/ConfirmationDialog'
import { ApplicationDialog, RequestDialog, leaveTypes } from '../components/LeaveDialogs'
import { useAuth } from '../features/auth/AuthContext'
import { useData } from '../context/DataContext'
import { ROLES } from '../data/constants'
import { formatDate } from '../services/access'
import { fetchLeave, submitLeave, updateLeave } from '../services/dataService'

const colors = { pending: 'gold', approved: 'green', rejected: 'red', withdrawn: 'grey' }
const capitalize = text => text[0].toUpperCase() + text.slice(1)
const statuses = Object.keys(colors).map(value => ({ value, label: capitalize(value) }))
const roles = ['student', 'teacher', 'hod'].map(value => ({ value, label: ROLES[value] }))
const messages = { approve: 'Leave approved', reject: 'Leave rejected', withdraw: 'Leave withdrawn' }
const reviewTitles = { teacher: 'Student Leave Requests', hod: 'Teacher Leave Requests', admin: 'HOD Leave Requests' }

function matches(row, filters) {
  const { search, from, to, ...exact } = filters
  if ((from && row.endDate < from) || (to && row.startDate > to)) return false
  if (Object.entries(exact).some(([key, value]) => value && row[key] !== value)) return false
  return !search || [row.applicantName, row.loginId, row.leaveType, row.reason, row.reviewerName, row.reviewRemarks]
    .some(value => value?.toLowerCase().includes(search.trim().toLowerCase()))
}

function Filters({ scope, role, classes, rows, values, setValues }) {
  const studentList = (scope === 'requests' && role === 'teacher') || (scope === 'overview' && role === 'hod')
  const overview = scope === 'overview' && role === 'admin'
  const change = (name, value) => setValues({ ...values, [name]: value })
  function dropdown(key, label, options) {
    return <FilterDropdown label={label} options={options} value={values[key] || ''} onChange={value => change(key, value)} />
  }
  function choices(list, key, label) {
    return Array.from(new Map(list.filter(r => r[key]).map(r => [r[key], label(r)])), ([value, label]) => ({ value, label }))
  }

  return (
    <div className="toolbar" style={{ alignItems: 'end' }}>
      <SearchBar value={values.search || ''} placeholder="Search leave requests" onChange={value => change('search', value)} />
      {overview && dropdown('departmentId', 'Department', choices(rows, 'departmentId', r => r.departmentName))}
      {overview && dropdown('role', 'Role', roles)}
      {studentList && dropdown('classId', 'Class', role === 'teacher'
        ? classes.map(c => ({ value: c.id, label: c.name })) : choices(rows, 'classId', r => r.className))}
      {scope === 'requests' && role === 'hod' &&
        dropdown('applicantId', 'Teacher', choices(rows, 'applicantId', r => r.applicantName + ' · ' + r.loginId))}
      {dropdown('leaveType', 'Leave type', leaveTypes)}
      {dropdown('status', 'Status', statuses)}
      <FormInput type="date" name="from" label="From" value={values.from || ''} onChange={change} />
      <FormInput type="date" name="to" label="To" value={values.to || ''} min={values.from} onChange={change} />
      <button className="btn" onClick={() => setValues({})}>Clear filters</button>
    </div>
  )
}

function LeaveList({ user, db, scope, classes }) {
  const { run } = useData()
  const [rows, setRows] = useState(null)
  const [error, setError] = useState('')
  const [version, setVersion] = useState(0)
  const [filters, setFilters] = useState({})
  const [dialog, setDialog] = useState(null)
  const [busy, setBusy] = useState(false)
  const mine = scope === 'mine'
  const review = scope === 'requests'
  const close = () => { if (!busy) setDialog(null) }
  const refresh = () => {
    setRows(null)
    setError('')
    setVersion(v => v + 1)
  }

  useEffect(() => {
    let current = true
    fetchLeave(scope).then(data => {
      if (current) setRows(data)
    }).catch(e => {
      if (current) setError(e.message)
    })
    return () => { current = false }
  }, [scope, version])

  async function save(action, fields, onInvalid) {
    if (busy) return
    setBusy(true)
    let stale = false
    const ok = await run(async () => {
      if (action === 'apply') await submitLeave(fields)
      else await updateLeave(dialog.row.id, action, fields)
    }, messages[action] || 'Leave request submitted', e => {
      if (onInvalid) {
        onInvalid(e)
        return true
      }
      stale = e.status === 409 || e.status === 403
    })
    setBusy(false)
    if (ok || stale) {
      setDialog(null)
      if (action === 'apply') setFilters({})
      refresh()
    }
  }

  if (error) return <div className="alert" role="alert">{error} <button className="btn btn-sm" onClick={refresh}>Try again</button></div>
  if (!rows) return <LoadingSpinner label="Loading leave requests…" />

  const invalidRange = filters.from && filters.to && filters.to < filters.from
  const visible = invalidRange ? [] : rows.filter(row => matches(row, filters))
  const columns = [
    ...(!mine ? [{ key: 'applicant', label: 'Applicant', render: r => <>
      <strong>{r.applicantName}</strong>
      <div className="muted">{r.loginId} · {ROLES[r.role]}</div>
      <small>{[r.departmentName, r.className].filter(Boolean).join(' · ')}</small>
    </> }] : []),
    { key: 'leaveType', label: 'Leave type' },
    { key: 'dates', label: 'From – To', render: r => <>{formatDate(r.startDate)}<br />{formatDate(r.endDate)}</> },
    { key: 'days', label: 'Days' },
    { key: 'createdAt', label: 'Applied', render: r => new Date(r.createdAt).toLocaleDateString('en-IN') },
    { key: 'status', label: 'Status', render: r => <span className={'badge badge-' + colors[r.status]}>{capitalize(r.status)}</span> },
    { key: 'review', label: 'Reviewed by / Remarks', render: r => r.reviewerName
      ? <><strong>{r.reviewerName}</strong><div className="clamp">{r.reviewRemarks || 'No remarks'}</div></> : '—' },
  ]

  return (
    <>
      <div className="page-header">
        <h2>{mine ? 'My Leave History' : review ? 'Requests and Decisions' : 'Leave Records'}</h2>
        <div className="actions">
          <button className="btn btn-sm" onClick={refresh}><RefreshCw size={15} />Refresh</button>
          {mine && <button className="btn btn-gold" onClick={() => setDialog({ type: 'apply' })}><Plus size={16} />Apply for Leave</button>}
        </div>
      </div>
      {(mine || scope === 'overview') && !invalidRange && (
        <div className="stats">
          <StatCard label="Total Applications" value={visible.length} icon={CalendarDays} />
          <StatCard label="Pending" value={visible.filter(r => r.status === 'pending').length} icon={Clock} />
          <StatCard label="Approved" value={visible.filter(r => r.status === 'approved').length} icon={CheckCircle2} />
          <StatCard label="Rejected" value={visible.filter(r => r.status === 'rejected').length} icon={XCircle} />
        </div>
      )}
      <Filters scope={scope} role={user.role} classes={classes} rows={rows} values={filters} setValues={setFilters} />
      {invalidRange ? <p className="alert" role="alert">To date must be on or after the from date.</p> : (
        <DataTable columns={columns} rows={visible} key={JSON.stringify(filters)}
          emptyTitle={rows.length ? 'No requests match these filters.' : mine ? 'You haven’t applied for leave yet.' : 'No leave requests yet.'}
          actions={row => (
            <div className="actions">
              <button className="btn btn-sm" onClick={() => setDialog({ type: 'details', row })}>
                {review && row.status === 'pending' ? 'Review' : 'Details'}
              </button>
              {mine && row.status === 'pending' && (
                <button className="btn btn-sm btn-danger-outline" onClick={() => setDialog({ type: 'withdraw', row })}>Withdraw</button>
              )}
            </div>
          )}
        />
      )}
      {dialog?.type === 'apply' && <ApplicationDialog user={user} db={db} history={rows} busy={busy}
        onClose={close} onSubmit={(fields, onInvalid) => save('apply', fields, onInvalid)} />}
      {dialog?.type === 'details' && <RequestDialog row={dialog.row} canReview={review && dialog.row.status === 'pending'}
        busy={busy} onClose={close} onDecision={save} />}
      {dialog?.type === 'withdraw' && <ConfirmationDialog title="Withdraw Leave Request" confirmLabel="Withdraw"
        message={`Withdraw ${dialog.row.leaveType} from ${formatDate(dialog.row.startDate)} to ${formatDate(dialog.row.endDate)}?`}
        onConfirm={() => save('withdraw', {})} onClose={close} />}
    </>
  )
}

export default function LeaveManagement() {
  const { user } = useAuth()
  const { db } = useData()
  const { role } = user
  const classes = db.classes.filter(c => c.departmentId === user.departmentId && (c.advisorId === user.id || c.coAdvisorId === user.id))
  const head = role === 'hod' && db.departments.some(d => d.id === user.departmentId && d.hodId === user.id)
  const tabs = []
  if (role !== 'admin') tabs.push(['mine', 'My Leave'])
  if (role === 'admin' || head || (role === 'teacher' && classes.length)) tabs.push(['requests', reviewTitles[role]])
  if (head || role === 'admin') tabs.push(['overview', head ? 'Student Leave Records' : 'College Leave Overview'])
  const [selected, setSelected] = useState('')
  const scope = tabs.some(([key]) => key === selected) ? selected : tabs[0][0]

  return (
    <>
      <PageHeader title="Leave Management" subtitle={scope === 'overview' ? 'Read-only records for the selected dates.' :
        scope === 'requests' ? 'Review pending requests and see previous decisions.' : 'Apply for leave and track your requests.'} />
      {tabs.length > 1 && <div className="tabs">
        {tabs.map(([key, label]) => <button key={key} className={scope === key ? 'active' : ''}
          aria-pressed={scope === key} onClick={() => setSelected(key)}>{label}</button>)}
      </div>}
      <LeaveList key={user.id + scope} user={user} db={db} classes={classes} scope={scope} />
    </>
  )
}
