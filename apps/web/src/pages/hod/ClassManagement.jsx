import { useEffect, useState } from 'react'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import PageHeader from '../../components/PageHeader'
import SearchBar from '../../components/SearchBar'
import DataTable from '../../components/DataTable'
import Modal from '../../components/Modal'
import RecordForm from '../../components/RecordForm'
import ConfirmationDialog from '../../components/ConfirmationDialog'
import { matches } from '../../components/management/useCrud'
import { SECTIONS, YEARS } from '../../data/constants'
import { useAuth } from '../../features/auth/AuthContext'
import { useData } from '../../context/DataContext'
import { deptCode, yearLabel } from '../../services/access'
import { fetchClasses, removeClass, saveClass } from '../../services/dataService'

export default function ClassManagement() {
  const { user } = useAuth()
  const { db, run } = useData()
  const [classes, setClasses] = useState([])
  const [loading, setLoading] = useState(true)
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState(null)
  const [deleting, setDeleting] = useState(null)

  const load = async () => {
    setLoading(true)
    try {
      const list = await fetchClasses(true)
      setClasses(list)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  const deptTeachers = db.teachers.filter(
    (t) => t.active && t.accountStatus !== 'inactive' && t.departmentId === user.departmentId,
  )
  const teacherOptions = deptTeachers.map((t) => ({ value: t.id, label: `${t.name} (${t.employeeId})` }))

  const fields = [
    { name: 'name', label: 'Class Name', wide: true },
    { name: 'year', label: 'Year of Study', type: 'select', options: YEARS },
    { name: 'section', label: 'Section', type: 'select', options: SECTIONS.map((s) => ({ value: s, label: s })) },
    {
      name: 'advisorId',
      label: 'Class Advisor',
      type: 'select',
      options: teacherOptions,
      validate: (v, all) => v === all.coAdvisorId && 'Advisor and Co-Advisor cannot be the same teacher.',
    },
    {
      name: 'coAdvisorId',
      label: 'Co-Advisor',
      type: 'select',
      options: teacherOptions,
      validate: (v, all) => v === all.advisorId && 'Advisor and Co-Advisor cannot be the same teacher.',
    },
  ]

  const rows = classes.filter((c) => matches(query, c.name, c.advisorName, c.coAdvisorName))

  return (
    <>
      <PageHeader title="Class Management" subtitle={`${deptCode(db, user.departmentId)} classes and advisor assignments`}>
        <button className="btn btn-gold" disabled={!user.departmentId} onClick={() => setEditing({})}>
          <Plus size={16} />Create Class
        </button>
      </PageHeader>

      <div className="toolbar">
        <SearchBar value={query} onChange={setQuery} placeholder="Search classes or advisors" />
      </div>

      <DataTable
        key={query + classes.length}
        rows={loading ? [] : rows}
        emptyTitle={loading ? 'Loading classes…' : 'No classes found'}
        columns={[
          { key: 'name', label: 'Class', render: (c) => <strong>{c.name}</strong> },
          { key: 'year', label: 'Year / Section', render: (c) => `${yearLabel(c.year)} · ${c.section}` },
          { key: 'advisor', label: 'Class Advisor', render: (c) => c.advisorName ? `${c.advisorName} (${c.advisorEmployeeId})` : '—' },
          { key: 'coAdvisor', label: 'Co-Advisor', render: (c) => c.coAdvisorName ? `${c.coAdvisorName} (${c.coAdvisorEmployeeId})` : '—' },
          { key: 'students', label: 'Students', render: (c) => c.studentCount ?? 0 },
          {
            key: 'status',
            label: 'Status',
            render: (c) => (
              <span className={`badge ${c.status === 'active' ? 'badge-green' : 'badge-grey'}`}>
                {c.status === 'active' ? 'Active' : 'Archived'}
              </span>
            ),
          },
        ]}
        actions={(c) =>
          c.status === 'active' ? (
            <>
              <button className="icon-btn" aria-label={`Edit ${c.name}`} onClick={() => setEditing(c)}><Pencil size={16} /></button>
              <button className="icon-btn danger" aria-label={`Delete ${c.name}`} onClick={() => setDeleting(c)}><Trash2 size={16} /></button>
            </>
          ) : null
        }
      />

      {editing && (
        <Modal title={editing.id ? 'Edit class' : 'Create class'} onClose={() => setEditing(null)}>
          <RecordForm
            key={editing.id || 'new'}
            fields={fields}
            initial={editing.id ? editing : { name: '', year: '', section: '', advisorId: '', coAdvisorId: '' }}
            onCancel={() => setEditing(null)}
            onSubmit={async (values) => {
              const payload = { ...(editing.id ? { id: editing.id } : {}), ...values, departmentId: user.departmentId }
              const ok = await run(() => saveClass(payload), editing.id ? 'Class updated' : 'Class created')
              if (ok) {
                setEditing(null)
                await load()
              }
            }}
          />
        </Modal>
      )}

      {deleting && (
        <ConfirmationDialog
          title="Delete / Archive Class"
          confirmLabel="Confirm"
          message={`Remove "${deleting.name}"? Classes with attendance or academic records will be archived to preserve history.`}
          onConfirm={async () => {
            await run(async () => {
              const res = await removeClass(deleting.id)
              await load()
              return res.db
            }, 'Class updated')
          }}
          onClose={() => setDeleting(null)}
        />
      )}
    </>
  )
}
