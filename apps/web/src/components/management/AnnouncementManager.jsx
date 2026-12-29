import { useState } from 'react'
import { Plus } from 'lucide-react'
import PageHeader from '../PageHeader'
import SearchBar from '../SearchBar'
import FilterDropdown from '../FilterDropdown'
import AnnouncementCard from '../AnnouncementCard'
import Pagination from '../Pagination'
import EmptyState from '../EmptyState'
import Modal from '../Modal'
import RecordForm from '../RecordForm'
import ConfirmationDialog from '../ConfirmationDialog'
import { deptOptions, matches, useCrud } from './useCrud'
import { ROLES, SECTIONS, YEARS } from '../../data/constants'
import { manageableAnnouncements, today, visibleAnnouncements } from '../../services/access'

const TARGETS = [
  { value: 'college', label: 'Entire College' },
  { value: 'department', label: 'Specific Department' },
  { value: 'year', label: 'Specific Year' },
  { value: 'section', label: 'Specific Section' },
  { value: 'role', label: 'Specific User Role' },
]

// mode: 'view' (read only), 'mine' (own records), 'manage' (everything the user may manage)
export default function AnnouncementManager({ mode = 'view', canCreate = false, title = 'Announcements' }) {
  const { user, db, editing, setEditing, deleting, setDeleting, save, remove } = useCrud('announcements', 'Announcement')
  const [query, setQuery] = useState('')
  const [audience, setAudience] = useState('')
  const [tab, setTab] = useState('manage')
  const [page, setPage] = useState(1)
  const isAdmin = user.role === 'admin'
  const hodTabs = user.role === 'hod'

  const manageable = manageableAnnouncements(db, user)
  const canManage = new Set(manageable.map((a) => a.id))
  let source = visibleAnnouncements(db, user)
  if (mode === 'mine') source = manageable
  if (mode === 'manage') {
    // HOD: department records are managed; college notices addressed to them are read only.
    source = hodTabs && tab === 'received' ? source.filter((a) => !canManage.has(a.id)) : manageable
  }
  const list = source.filter((a) => matches(query, a.title, a.description, a.authorName) && (!audience || a.target.type === audience))
  const perPage = 6
  const safePage = Math.min(page, Math.max(1, Math.ceil(list.length / perPage)))

  const fields = [
    { name: 'title', label: 'Title', wide: true },
    { name: 'description', label: 'Description', type: 'textarea' },
    { name: 'type', label: 'Target audience', type: 'select', options: isAdmin ? TARGETS : TARGETS.slice(1) },
    { name: 'important', label: 'Priority', type: 'select', options: [{ value: 'no', label: 'Normal' }, { value: 'yes', label: 'Important notice' }] },
    { name: 'expiryDate', label: 'Expiry date', type: 'date', required: false, hint: 'Optional. Leave blank to keep active indefinitely.' },
    { name: 'departmentId', label: 'Department', type: 'select', options: deptOptions(db), disabled: !isAdmin,
      show: (v) => v.type && v.type !== 'college', required: false,
      hint: isAdmin ? 'Leave empty for all departments (year, section or role targets).' : undefined },
    { name: 'year', label: 'Year', type: 'select', options: YEARS, show: (v) => v.type === 'year' || v.type === 'section' },
    { name: 'section', label: 'Section', type: 'select', options: SECTIONS.map((s) => ({ value: s, label: s })), show: (v) => v.type === 'section' },
    { name: 'role', label: 'User role', type: 'select', show: (v) => v.type === 'role',
      options: (isAdmin ? ['student', 'teacher', 'hod'] : ['student', 'teacher']).map((r) => ({ value: r, label: ROLES[r] })) },
  ]
  // "Specific Department" must name one.
  fields[2].validate = (type, v) => type === 'department' && isAdmin && !v.departmentId && 'Also choose a department below.'

  const initial = editing?.id
    ? { ...editing, ...editing.target, important: editing.important ? 'yes' : 'no' }
    : { important: 'no', departmentId: isAdmin ? '' : user.departmentId }

  const submit = (v) => {
    const departmentId = isAdmin ? v.departmentId : user.departmentId
    return save({
      id: editing.id,
      title: v.title,
      description: v.description,
      important: v.important === 'yes',
      expiryDate: v.expiryDate || '',
      target: { type: v.type, departmentId: v.type === 'college' ? '' : departmentId, year: v.year, section: v.section, role: v.role },
      departmentId: isAdmin ? (v.type === 'college' ? '' : departmentId) : user.departmentId,
      ...(editing.id ? {} : { authorId: user.id, authorName: user.name, date: today() }),
    })
  }

  return (
    <>
      <PageHeader title={title} subtitle={mode === 'mine' ? 'Announcements you have published' : mode === 'manage' ? 'Create and manage announcements' : 'Notices addressed to you'}>
        {canCreate && <button className="btn btn-gold" disabled={!isAdmin && !user.departmentId} onClick={() => setEditing({})}><Plus size={16} />New Announcement</button>}
      </PageHeader>

      {mode === 'manage' && hodTabs && (
        <div className="tabs">
          <button className={tab === 'manage' ? 'active' : ''} onClick={() => { setTab('manage'); setPage(1) }}>Department</button>
          <button className={tab === 'received' ? 'active' : ''} onClick={() => { setTab('received'); setPage(1) }}>College notices for you</button>
        </div>
      )}

      <div className="toolbar">
        <SearchBar value={query} onChange={(v) => { setQuery(v); setPage(1) }} placeholder="Search announcements" />
        <FilterDropdown label="Audience" value={audience} onChange={(v) => { setAudience(v); setPage(1) }} options={TARGETS} />
      </div>

      {list.length ? (
        <div className="list">
          {list.slice((safePage - 1) * perPage, safePage * perPage).map((a) => {
            const allowed = mode !== 'view' && canManage.has(a.id)
            return <AnnouncementCard key={a.id} item={a} onEdit={allowed ? setEditing : undefined} onDelete={allowed ? setDeleting : undefined} />
          })}
          <Pagination page={safePage} pageSize={perPage} total={list.length} onChange={setPage} />
        </div>
      ) : <div className="card"><EmptyState title="No announcements found" /></div>}

      {editing && (
        <Modal title={editing.id ? 'Edit announcement' : 'New announcement'} onClose={() => setEditing(null)}>
          <RecordForm fields={fields} initial={initial} onSubmit={submit} onCancel={() => setEditing(null)} submitLabel={editing.id ? 'Save changes' : 'Publish'} />
        </Modal>
      )}
      {deleting && <ConfirmationDialog title="Delete announcement" message={`Delete "${deleting.title}"?`} onConfirm={remove} onClose={() => setDeleting(null)} />}
    </>
  )
}
