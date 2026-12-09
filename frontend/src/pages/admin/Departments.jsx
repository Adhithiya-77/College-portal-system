import { useEffect, useState } from 'react'
import { Link2, Pencil, Plus, Trash2 } from 'lucide-react'
import PageHeader from '../../components/PageHeader'
import SearchBar from '../../components/SearchBar'
import DataTable from '../../components/DataTable'
import Modal from '../../components/Modal'
import RecordForm from '../../components/RecordForm'
import ConfirmationDialog from '../../components/ConfirmationDialog'
import { matches, useCrud } from '../../components/management/useCrud'
import { fetchEligibleHods } from '../../services/dataService'

export default function Departments() {
  const { db, run, editing, setEditing, deleting, setDeleting, remove } = useCrud('departments', 'Department')
  const [query, setQuery] = useState('')
  const [assigning, setAssigning] = useState(null)
  const [eligibleHods, setEligibleHods] = useState([])
  const [hodsLoading, setHodsLoading] = useState(false)
  const [hodsError, setHodsError] = useState('')

  const hodOf = (id) => db.hods.find((h) => h.departmentId === id)
  const count = (list, id) => list.filter((r) => r.departmentId === id).length

  const activeTargetDeptId = editing?.id || assigning?.id || null
  const isModalOpen = Boolean(editing || assigning)

  useEffect(() => {
    if (!isModalOpen) return undefined
    let cancelled = false
    setHodsLoading(true)
    setHodsError('')
    fetchEligibleHods(activeTargetDeptId || '')
      .then((list) => {
        if (!cancelled) setEligibleHods(Array.isArray(list) ? list : [])
      })
      .catch((err) => {
        if (!cancelled) setHodsError(err.message || 'Could not load eligible HODs.')
      })
      .finally(() => {
        if (!cancelled) setHodsLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [isModalOpen, activeTargetDeptId])

  const hodOptions = eligibleHods.map((h) => ({ value: h.id, label: `${h.name} (${h.employeeId})` }))

  const fields = [
    { name: 'code', label: 'Department Code' },
    { name: 'name', label: 'Department Name' },
    {
      name: 'hodId',
      label: 'Assign HOD',
      type: 'select',
      required: false,
      wide: true,
      emptyLabel: 'No HOD Assigned',
      disabled: hodsLoading,
      options: hodOptions,
      hint: hodsLoading
        ? 'Loading eligible HODs…'
        : 'Only active, unassigned HODs are listed (plus the current HOD when editing).',
    },
    { name: 'description', label: 'Description', type: 'textarea', required: false },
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
          <button className="icon-btn" aria-label={`${hodOf(d.id) ? 'Change or remove' : 'Assign'} HOD for ${d.code}`} title="Assign or change HOD" onClick={() => setAssigning(d)}><Link2 size={16} /></button>
          <button className="icon-btn" aria-label={`Edit ${d.code}`} onClick={() => setEditing(d)}><Pencil size={16} /></button>
          <button className="icon-btn danger" aria-label={`Delete ${d.code}`} onClick={() => setDeleting(d)}><Trash2 size={16} /></button>
        </>
      )} />
      {editing && (
        <Modal title={editing.id ? 'Edit department' : 'Add department'} onClose={() => setEditing(null)}>
          {hodsError && <div className="alert" role="alert">{hodsError}</div>}
          <RecordForm
            key={editing.id || 'new'}
            fields={fields}
            initial={editing.id ? { ...editing, hodId: editing.hodId || hodOf(editing.id)?.id || '' } : { code: '', name: '', description: '', hodId: '' }}
            onCancel={() => setEditing(null)}
            onSubmit={async (values) => {
              const payload = {
                ...(editing.id ? { id: editing.id } : {}),
                code: values.code,
                name: values.name,
                description: values.description || '',
                hodId: values.hodId || null,
              }
              const msg = editing.id
                ? 'Department updated'
                : payload.hodId
                  ? 'Department created and HOD assigned'
                  : 'Department created'
              if (await run((s) => s.saveDepartment(payload), msg)) setEditing(null)
            }}
          />
        </Modal>
      )}
      {assigning && (
        <Modal title={`Assign HOD · ${assigning.code}`} onClose={() => setAssigning(null)}>
          {hodsError && <div className="alert" role="alert">{hodsError}</div>}
          <RecordForm
            key={assigning.id}
            fields={[{ name: 'hodId', label: 'Assign HOD', type: 'select', required: false, wide: true, emptyLabel: 'No HOD Assigned', disabled: hodsLoading, hint: hodsLoading ? 'Loading eligible HODs…' : 'Only active, unassigned HODs and the current HOD are listed.', options: hodOptions }]}
            initial={{ hodId: hodOf(assigning.id)?.id || '' }}
            onCancel={() => setAssigning(null)}
            submitLabel="Confirm assignment"
            onSubmit={async ({ hodId }) => {
              const selected = eligibleHods.find((h) => h.id === hodId) || db.hods.find((h) => h.id === hodId)
              const message = hodId ? `Assign ${selected?.name || 'this HOD'} to ${assigning.code}?` : `Remove the HOD assignment for ${assigning.code}?`
              if (!window.confirm(message)) return
              if (await run((s) => s.assignDepartmentHod(assigning.id, hodId || null), hodId ? 'HOD assigned' : 'HOD assignment removed')) setAssigning(null)
            }}
          />
        </Modal>
      )}
      {deleting && <ConfirmationDialog title="Delete department" message={`Delete ${deleting.code}? Departments with linked records cannot be deleted.`} onConfirm={remove} onClose={() => setDeleting(null)} />}
    </>
  )
}
