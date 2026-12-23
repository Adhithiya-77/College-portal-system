import { useState } from 'react'
import { Copy, KeyRound, Pencil, Plus, Trash2 } from 'lucide-react'
import PageHeader from '../PageHeader'
import SearchBar from '../SearchBar'
import FilterDropdown from '../FilterDropdown'
import DataTable from '../DataTable'
import Modal from '../Modal'
import RecordForm from '../RecordForm'
import ConfirmationDialog from '../ConfirmationDialog'
import { deptOptions, matches, useCrud } from './useCrud'
import { SECTIONS, YEARS } from '../../data/constants'
import { departmentScope, deptCode, yearLabel } from '../../services/access'
import { PASSWORD_HINT, validatePasswordStrength } from '../../utils/passwordPolicy'

const TYPES = {
  students: { title: 'Student Management', noun: 'Student', idKey: 'registerNo', idLabel: 'Register Number' },
  teachers: { title: 'Teacher Management', noun: 'Teacher', idKey: 'employeeId', idLabel: 'Employee ID' },
  hods: { title: 'HOD Management', noun: 'HOD', idKey: 'employeeId', idLabel: 'Employee ID' },
}

export default function PeopleManager({ type }) {
  const cfg = TYPES[type]
  const { user, db, run, editing, setEditing, deleting, setDeleting, save, remove } = useCrud(type, cfg.noun)
  const [query, setQuery] = useState('')
  const [filters, setFilters] = useState({ departmentId: '', year: '', section: '' })
  const [activationInfo, setActivationInfo] = useState(null)
  const [copied, setCopied] = useState(false)
  const isStudent = type === 'students'
  const isAdmin = user.role === 'admin'
  const isCreating = Boolean(editing && !editing.id)
  const sections = SECTIONS.map((s) => ({ value: s, label: s }))

  const rows = departmentScope(db[type], user).filter((r) =>
    matches(query, r.name, r[cfg.idKey], r.email, r.phone) &&
    Object.entries(filters).every(([k, v]) => !v || r[k] === v))

  const fields = [
    { name: 'name', label: 'Name' },
    ...(isCreating
      ? []
      : [{ name: cfg.idKey, label: cfg.idLabel, disabled: true }]),
    ...(type !== 'hods' ? [{
      name: 'departmentId',
      label: 'Department',
      type: 'select',
      options: deptOptions(db),
      disabled: !isAdmin,
      required: true,
    }] : []),
    ...(isStudent
      ? [{ name: 'year', label: 'Year', type: 'select', options: YEARS }, { name: 'section', label: 'Section', type: 'select', options: sections }]
      : [{ name: 'designation', label: 'Designation' }]),
    { name: 'email', label: 'Email', type: 'email' },
    { name: 'phone', label: 'Phone', type: 'tel' },
    ...(!isStudent && isCreating
      ? [
          {
            name: 'initialPassword',
            label: 'Temporary Initial Password',
            type: 'password',
            hint: `${PASSWORD_HINT} User must change it on first login.`,
            validate: (v) => validatePasswordStrength(v),
          },
          {
            name: 'confirmPassword',
            label: 'Confirm Initial Password',
            type: 'password',
            validate: (v, all) => v !== all.initialPassword && 'Passwords do not match.',
          },
        ]
      : []),
  ]

  const columns = [
    { key: 'name', label: 'Name', render: (r) => <strong>{r.name}</strong> },
    { key: 'id', label: cfg.idLabel, render: (r) => r[cfg.idKey] },
    { key: 'dept', label: 'Department', render: (r) => (r.departmentId ? deptCode(db, r.departmentId) : 'Unassigned') },
    ...(isStudent
      ? [
          { key: 'year', label: 'Year / Section', render: (r) => `${yearLabel(r.year)} · ${r.section}` },
          {
            key: 'status',
            label: 'Account',
            render: (r) =>
              r.accountStatus === 'pending' ? (
                <span className="badge badge-gold">Pending activation</span>
              ) : (
                <span className={`badge ${r.active ? 'badge-green' : 'badge-red'}`}>{r.active ? 'Active' : 'Inactive'}</span>
              ),
          },
        ]
      : [{ key: 'designation', label: 'Designation' }]),
    { key: 'contact', label: 'Contact', render: (r) => <>{r.email}<br /><small className="muted">{r.phone}</small></> },
  ]

  const setFilter = (key) => (value) => setFilters((f) => ({ ...f, [key]: value }))

  const reissueToken = async (student) => {
    await run(async (s) => {
      const info = await s.reissueActivationToken(student.id)
      setCopied(false)
      setActivationInfo({
        name: student.name,
        registerNo: info.registerNo || student.registerNo,
        token: info.activationToken,
        expiresAt: info.activationExpiresAt,
      })
      return null
    })
  }

  const activationLink = activationInfo
    ? `${window.location.origin}/activate-account?token=${encodeURIComponent(activationInfo.token)}`
    : ''

  const copyActivation = async () => {
    try {
      await navigator.clipboard.writeText(activationLink)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  return (
    <>
      <PageHeader title={cfg.title} subtitle={isAdmin ? 'All departments' : `${deptCode(db, user.departmentId)} department records`}>
        <button className="btn btn-gold" disabled={!isAdmin && !user.departmentId} onClick={() => setEditing({})}><Plus size={16} />Add {cfg.noun}</button>
      </PageHeader>

      <div className="toolbar">
        <SearchBar value={query} onChange={setQuery} placeholder={`Search by name, ID or email`} />
        {isAdmin && <FilterDropdown label="Department" value={filters.departmentId} onChange={setFilter('departmentId')} options={deptOptions(db)} />}
        {isStudent && <FilterDropdown label="Year" value={filters.year} onChange={setFilter('year')} options={YEARS} />}
        {isStudent && <FilterDropdown label="Section" value={filters.section} onChange={setFilter('section')} options={sections} />}
      </div>

      <DataTable key={query + JSON.stringify(filters)} columns={columns} rows={rows} actions={(r) => (
        <>
          {isStudent && r.accountStatus === 'pending' && (
            <button className="icon-btn" title="Issue new activation token" aria-label={`Activation token for ${r.name}`} onClick={() => reissueToken(r)}>
              <KeyRound size={16} />
            </button>
          )}
          <button className="icon-btn" aria-label={`Edit ${r.name}`} onClick={() => setEditing(r)}><Pencil size={16} /></button>
          <button className="icon-btn danger" aria-label={`Delete ${r.name}`} onClick={() => setDeleting(r)}><Trash2 size={16} /></button>
        </>
      )} />

      {editing && (
        <Modal title={`${editing.id ? 'Edit' : 'Add'} ${cfg.noun}`} onClose={() => setEditing(null)}>
          <RecordForm
            fields={fields}
            initial={editing.id ? editing : { departmentId: isAdmin ? '' : user.departmentId }}
            onCancel={() => setEditing(null)}
            onSubmit={async (values) => {
              await save(
                {
                  ...values,
                  ...(editing.id ? { id: editing.id, [cfg.idKey]: editing[cfg.idKey] } : {}),
                  departmentId: isAdmin ? values.departmentId : user.departmentId,
                },
                (created) => {
                  if (isStudent && !editing.id && created?.activationToken) {
                    setCopied(false)
                    setActivationInfo({
                      name: created.name,
                      registerNo: created.registerNo,
                      token: created.activationToken,
                      expiresAt: created.activationExpiresAt,
                    })
                  }
                },
              )
            }}
          />
        </Modal>
      )}
      {activationInfo && (
        <Modal title="Student Account Activation Token" onClose={() => setActivationInfo(null)}>
          <p>
            Share this single-use activation token or link securely with <strong>{activationInfo.name}</strong> ({activationInfo.registerNo}) so they can set their own password.
          </p>
          <div className="field wide">
            <label>Activation Token</label>
            <input readOnly value={activationInfo.token} onFocus={(e) => e.target.select()} />
            <small className="muted">Expires: {new Date(activationInfo.expiresAt).toLocaleString()} · Shown only once.</small>
          </div>
          <div className="field wide" style={{ marginTop: 12 }}>
            <label>Activation Link</label>
            <input readOnly value={activationLink} onFocus={(e) => e.target.select()} />
          </div>
          <div className="form-actions" style={{ marginTop: 16 }}>
            <button type="button" className="btn" onClick={copyActivation}>
              <Copy size={15} />{copied ? 'Copied link' : 'Copy activation link'}
            </button>
            <button type="button" className="btn btn-gold" onClick={() => setActivationInfo(null)}>Done</button>
          </div>
        </Modal>
      )}
      {deleting && <ConfirmationDialog title={`Delete ${cfg.noun}`} message={`Delete ${deleting.name}? This cannot be undone.`} onConfirm={remove} onClose={() => setDeleting(null)} />}
    </>
  )
}
