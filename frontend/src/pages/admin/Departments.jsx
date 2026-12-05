import { useState } from 'react'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import PageHeader from '../../components/PageHeader'
import SearchBar from '../../components/SearchBar'
import DataTable from '../../components/DataTable'
import Modal from '../../components/Modal'
import RecordForm from '../../components/RecordForm'
import ConfirmationDialog from '../../components/ConfirmationDialog'
import { matches, useCrud } from '../../components/management/useCrud'

export default function Departments() {
  const { user, db, run, editing, setEditing, deleting, setDeleting, remove } = useCrud('departments', 'Department')
  const [query, setQuery] = useState('')
  const hodOf = (id) => db.hods.find((h) => h.departmentId === id)
  const count = (list, id) => list.filter((r) => r.departmentId === id).length

  const fields = [
    { name: 'code', label: 'Short code' },
    { name: 'name', label: 'Department name' },
    { name: 'hodId', label: 'Assign HOD', type: 'select', required: false, wide: true, hint: 'A HOD heads one department. Choosing one moves them here.',
      options: db.hods.map((h) => ({ value: h.id, label: `${h.name} (${h.employeeId})` })) },
  ]

  return (
    <>
      <PageHeader title="Department Management" subtitle="Departments and their heads">
        <button className="btn btn-gold" onClick={() => setEditing({})}><Plus size={16} />Add Department</button>
      </PageHeader>
      <div className="toolbar"><SearchBar value={query} onChange={setQuery} placeholder="Search departments" /></div>
      <DataTable key={query} rows={db.departments.filter((d) => matches(query, d.code, d.name))} columns={[
        { key: 'code', label: 'Code', render: (d) => <strong>{d.code}</strong> },
        { key: 'name', label: 'Department' },
        { key: 'hod', label: 'HOD', render: (d) => hodOf(d.id)?.name || <span className="badge badge-grey">Unassigned</span> },
        { key: 'students', label: 'Students', render: (d) => count(db.students, d.id) },
        { key: 'teachers', label: 'Teachers', render: (d) => count(db.teachers, d.id) },
      ]} actions={(d) => (
        <>
          <button className="icon-btn" aria-label={`Edit ${d.code}`} onClick={() => setEditing(d)}><Pencil size={16} /></button>
          <button className="icon-btn danger" aria-label={`Delete ${d.code}`} onClick={() => setDeleting(d)}><Trash2 size={16} /></button>
        </>
      )} />
      {editing && (
        <Modal title={editing.id ? 'Edit department' : 'Add department'} onClose={() => setEditing(null)}>
          <RecordForm fields={fields} initial={{ ...editing, hodId: editing.id ? hodOf(editing.id)?.id || '' : '' }} onCancel={() => setEditing(null)}
            onSubmit={async ({ hodId, ...values }) => {
              const record = editing.id ? { ...values, id: editing.id } : values
              if (await run((s) => s.saveDepartment(record, hodId, user), 'Department saved')) setEditing(null)
            }} />
        </Modal>
      )}
      {deleting && <ConfirmationDialog title="Delete department" message={`Delete ${deleting.code}? Departments with linked records cannot be deleted.`} onConfirm={remove} onClose={() => setDeleting(null)} />}
    </>
  )
}
