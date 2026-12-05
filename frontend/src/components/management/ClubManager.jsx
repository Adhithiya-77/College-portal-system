import { useState } from 'react'
import { Eye, Pencil, Plus, Trash2 } from 'lucide-react'
import PageHeader from '../PageHeader'
import SearchBar from '../SearchBar'
import FilterDropdown from '../FilterDropdown'
import DataTable from '../DataTable'
import Modal from '../Modal'
import RecordForm from '../RecordForm'
import ConfirmationDialog from '../ConfirmationDialog'
import { deptOptions, matches, useCrud } from './useCrud'
import { departmentScope, deptCode, formatDate } from '../../services/access'

export default function ClubManager() {
  const { user, db, editing, setEditing, deleting, setDeleting, save, remove } = useCrud('clubs', 'Club')
  const [query, setQuery] = useState('')
  const [dept, setDept] = useState('')
  const [viewing, setViewing] = useState(null)
  const isAdmin = user.role === 'admin'

  const rows = departmentScope(db.clubs, user).filter((c) =>
    matches(query, c.name, c.coordinator) && (!dept || (c.departmentId || 'college') === dept))

  const fields = [
    { name: 'name', label: 'Club name' },
    { name: 'coordinator', label: 'Coordinator' },
    { name: 'departmentId', label: 'Department', type: 'select', options: deptOptions(db), disabled: !isAdmin, required: false, hint: isAdmin ? 'Leave empty for a college-wide club.' : undefined },
    { name: 'activityDate', label: 'Next activity date', type: 'date' },
    { name: 'activityTitle', label: 'Next activity', wide: true },
    { name: 'description', label: 'Description', type: 'textarea' },
  ]

  return (
    <>
      <PageHeader title="Club Management" subtitle={isAdmin ? 'College-wide and department clubs' : `${deptCode(db, user.departmentId)} clubs`}>
        <button className="btn btn-gold" disabled={!isAdmin && !user.departmentId} onClick={() => setEditing({})}><Plus size={16} />Create Club</button>
      </PageHeader>
      <div className="toolbar">
        <SearchBar value={query} onChange={setQuery} placeholder="Search clubs" />
        {isAdmin && <FilterDropdown label="Scope" value={dept} onChange={setDept} options={[{ value: 'college', label: 'College-wide' }, ...deptOptions(db)]} />}
      </div>
      <DataTable key={query + dept} rows={rows} columns={[
        { key: 'name', label: 'Club', render: (c) => <strong>{c.name}</strong> },
        { key: 'dept', label: 'Department', render: (c) => deptCode(db, c.departmentId) },
        { key: 'coordinator', label: 'Coordinator' },
        { key: 'activity', label: 'Next activity', render: (c) => <>{c.activityTitle}<br /><small className="muted">{formatDate(c.activityDate)}</small></> },
      ]} actions={(c) => (
        <>
          <button className="icon-btn" aria-label={`View ${c.name}`} onClick={() => setViewing(c)}><Eye size={16} /></button>
          <button className="icon-btn" aria-label={`Edit ${c.name}`} onClick={() => setEditing(c)}><Pencil size={16} /></button>
          <button className="icon-btn danger" aria-label={`Delete ${c.name}`} onClick={() => setDeleting(c)}><Trash2 size={16} /></button>
        </>
      )} />
      {viewing && (
        <Modal title={viewing.name} onClose={() => setViewing(null)}>
          <p>{viewing.description}</p>
          <p><b>Department:</b> {deptCode(db, viewing.departmentId)}<br /><b>Coordinator:</b> {viewing.coordinator}<br /><b>Next activity:</b> {viewing.activityTitle} ({formatDate(viewing.activityDate)})</p>
        </Modal>
      )}
      {editing && (
        <Modal title={editing.id ? 'Edit club' : 'Create club'} onClose={() => setEditing(null)}>
          <RecordForm fields={fields} initial={editing.id ? editing : { departmentId: isAdmin ? '' : user.departmentId }} onCancel={() => setEditing(null)}
            onSubmit={(v) => save({ ...v, id: editing.id, departmentId: isAdmin ? v.departmentId : user.departmentId })} />
        </Modal>
      )}
      {deleting && <ConfirmationDialog title="Delete club" message={`Delete "${deleting.name}"?`} onConfirm={remove} onClose={() => setDeleting(null)} />}
    </>
  )
}
