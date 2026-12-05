import { useState } from 'react'
import { Pencil, Plus, Trash2 } from 'lucide-react'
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

const TYPES = {
  students: { title: 'Student Management', noun: 'Student', idKey: 'registerNo', idLabel: 'Register Number' },
  teachers: { title: 'Teacher Management', noun: 'Teacher', idKey: 'employeeId', idLabel: 'Employee ID' },
  hods: { title: 'HOD Management', noun: 'HOD', idKey: 'employeeId', idLabel: 'Employee ID' },
}

export default function PeopleManager({ type }) {
  const cfg = TYPES[type]
  const { user, db, editing, setEditing, deleting, setDeleting, save, remove } = useCrud(type, cfg.noun)
  const [query, setQuery] = useState('')
  const [filters, setFilters] = useState({ departmentId: '', year: '', section: '' })
  const isStudent = type === 'students'
  const isAdmin = user.role === 'admin'
  const sections = SECTIONS.map((s) => ({ value: s, label: s }))

  const rows = departmentScope(db[type], user).filter((r) =>
    matches(query, r.name, r[cfg.idKey], r.email, r.phone) &&
    Object.entries(filters).every(([k, v]) => !v || r[k] === v))

  const fields = [
    { name: 'name', label: 'Name' },
    { name: cfg.idKey, label: cfg.idLabel, validate: (v) => !/^[A-Za-z0-9-]{3,20}$/.test(v) && 'Use 3–20 letters, numbers or hyphens.' },
    { name: 'departmentId', label: 'Department', type: 'select', options: deptOptions(db), disabled: !isAdmin, required: type !== 'hods', hint: type === 'hods' ? 'Choosing a department replaces its current HOD.' : undefined },
    ...(isStudent
      ? [{ name: 'year', label: 'Year', type: 'select', options: YEARS }, { name: 'section', label: 'Section', type: 'select', options: sections }]
      : [{ name: 'designation', label: 'Designation' }]),
    { name: 'email', label: 'Email', type: 'email' },
    { name: 'phone', label: 'Phone', type: 'tel' },
  ]

  const columns = [
    { key: 'name', label: 'Name', render: (r) => <strong>{r.name}</strong> },
    { key: 'id', label: cfg.idLabel, render: (r) => r[cfg.idKey] },
    { key: 'dept', label: 'Department', render: (r) => (r.departmentId ? deptCode(db, r.departmentId) : 'Unassigned') },
    ...(isStudent
      ? [{ key: 'year', label: 'Year / Section', render: (r) => `${yearLabel(r.year)} · ${r.section}` }]
      : [{ key: 'designation', label: 'Designation' }]),
    { key: 'contact', label: 'Contact', render: (r) => <>{r.email}<br /><small className="muted">{r.phone}</small></> },
  ]

  const setFilter = (key) => (value) => setFilters((f) => ({ ...f, [key]: value }))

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
          <button className="icon-btn" aria-label={`Edit ${r.name}`} onClick={() => setEditing(r)}><Pencil size={16} /></button>
          <button className="icon-btn danger" aria-label={`Delete ${r.name}`} onClick={() => setDeleting(r)}><Trash2 size={16} /></button>
        </>
      )} />

      {editing && (
        <Modal title={`${editing.id ? 'Edit' : 'Add'} ${cfg.noun}`} onClose={() => setEditing(null)}>
          <RecordForm fields={fields} initial={editing.id ? editing : { departmentId: isAdmin ? '' : user.departmentId }}
            onCancel={() => setEditing(null)}
            onSubmit={(values) => save({ ...values, id: editing.id, departmentId: isAdmin ? values.departmentId : user.departmentId })} />
        </Modal>
      )}
      {deleting && <ConfirmationDialog title={`Delete ${cfg.noun}`} message={`Delete ${deleting.name}? This cannot be undone.`} onConfirm={remove} onClose={() => setDeleting(null)} />}
    </>
  )
}
