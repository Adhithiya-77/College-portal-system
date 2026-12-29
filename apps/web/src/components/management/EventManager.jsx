import { useState } from 'react'
import { Ban, Pencil, Plus, Trash2, Users } from 'lucide-react'
import PageHeader from '../PageHeader'
import SearchBar from '../SearchBar'
import FilterDropdown from '../FilterDropdown'
import DataTable from '../DataTable'
import Modal from '../Modal'
import RecordForm from '../RecordForm'
import ConfirmationDialog from '../ConfirmationDialog'
import { deptOptions, matches, useCrud } from './useCrud'
import { EVENT_IMAGES } from '../../data/constants'
import { departmentScope, deptCode, formatDate, formatTime, today, yearLabel } from '../../services/access'

const stateOf = (e) => (e.status === 'cancelled' ? 'Cancelled' : e.date < today() ? 'Completed' : 'Upcoming')

export default function EventManager() {
  const { user, db, run, editing, setEditing, deleting, setDeleting, save, remove } = useCrud('events', 'Event')
  const [query, setQuery] = useState('')
  const [state, setState] = useState('')
  const [cancelling, setCancelling] = useState(null)
  const [viewing, setViewing] = useState(null)
  const isAdmin = user.role === 'admin'

  const rows = departmentScope(db.events, user)
    .filter((e) => matches(query, e.name, e.venue, e.organizer) && (!state || stateOf(e) === state))
    .sort((a, b) => b.date.localeCompare(a.date))
  const regs = (id) => db.registrations.filter((r) => r.eventId === id)

  const fields = [
    { name: 'name', label: 'Event name', wide: true },
    { name: 'date', label: 'Date', type: 'date', validate: (v) => v < today() && v !== editing?.date && 'Choose today or a future date.' },
    { name: 'time', label: 'Time', type: 'time' },
    { name: 'venue', label: 'Venue' },
    { name: 'organizer', label: 'Organizer' },
    { name: 'departmentId', label: 'Department', type: 'select', options: deptOptions(db), disabled: !isAdmin, required: false, hint: isAdmin ? 'Leave empty for a college-wide event.' : undefined },
    { name: 'capacity', label: 'Seats', type: 'number', validate: (v) => !(Number.isInteger(+v) && +v > 0) && 'Enter a whole number above 0.' },
    { name: 'image', label: 'Image', type: 'select', options: EVENT_IMAGES },
    { name: 'description', label: 'Description', type: 'textarea' },
  ]

  const attendees = viewing ? regs(viewing.id).map((r) => ({ ...db.students.find((s) => s.id === r.studentId), id: r.id, on: r.date })) : []

  return (
    <>
      <PageHeader title="Event Management" subtitle={isAdmin ? 'College-wide and department events' : `${deptCode(db, user.departmentId)} events`}>
        <button className="btn btn-gold" disabled={!isAdmin && !user.departmentId} onClick={() => setEditing({})}><Plus size={16} />Create Event</button>
      </PageHeader>
      <div className="toolbar">
        <SearchBar value={query} onChange={setQuery} placeholder="Search events" />
        <FilterDropdown label="Status" value={state} onChange={setState} options={['Upcoming', 'Completed', 'Cancelled'].map((s) => ({ value: s, label: s }))} />
      </div>
      <DataTable key={query + state} rows={rows} columns={[
        { key: 'name', label: 'Event', render: (e) => <><strong>{e.name}</strong><br /><small className="muted">{e.venue} · {e.organizer}</small></> },
        { key: 'when', label: 'Date & time', render: (e) => <>{formatDate(e.date)}<br /><small className="muted">{formatTime(e.time)}</small></> },
        { key: 'dept', label: 'Department', render: (e) => deptCode(db, e.departmentId) },
        { key: 'regs', label: 'Registrations', render: (e) => `${regs(e.id).length} / ${e.capacity}` },
        { key: 'state', label: 'Status', render: (e) => <span className={`badge ${{ Upcoming: 'badge-green', Cancelled: 'badge-red', Completed: 'badge-grey' }[stateOf(e)]}`}>{stateOf(e)}</span> },
      ]} actions={(e) => (
        <>
          <button className="icon-btn" title="View registrations" aria-label={`Registrations for ${e.name}`} onClick={() => setViewing(e)}><Users size={16} /></button>
          <button className="icon-btn" title="Edit" aria-label={`Edit ${e.name}`} onClick={() => setEditing(e)}><Pencil size={16} /></button>
          <button className="icon-btn" title="Cancel event" aria-label={`Cancel ${e.name}`} disabled={stateOf(e) !== 'Upcoming'} onClick={() => setCancelling(e)}><Ban size={16} /></button>
          <button className="icon-btn danger" title="Delete" aria-label={`Delete ${e.name}`} onClick={() => setDeleting(e)}><Trash2 size={16} /></button>
        </>
      )} />

      {viewing && (
        <Modal title={`Registrations · ${viewing.name}`} onClose={() => setViewing(null)}>
          <DataTable rows={attendees} pageSize={6} emptyTitle="No registrations yet" columns={[
            { key: 'name', label: 'Name' },
            { key: 'registerNo', label: 'Register No.' },
            { key: 'class', label: 'Class', render: (s) => `${deptCode(db, s.departmentId)} · ${yearLabel(s.year)} ${s.section}` },
            { key: 'on', label: 'Registered on', render: (s) => formatDate(s.on) },
          ]} />
        </Modal>
      )}
      {editing && (
        <Modal title={editing.id ? 'Edit event' : 'Create event'} onClose={() => setEditing(null)}>
          <RecordForm fields={fields} initial={editing.id ? editing : { departmentId: isAdmin ? '' : user.departmentId, image: EVENT_IMAGES[0].value }} onCancel={() => setEditing(null)}
            onSubmit={(v) => save({ ...v, id: editing.id, departmentId: isAdmin ? v.departmentId : user.departmentId })} />
        </Modal>
      )}
      {cancelling && <ConfirmationDialog title="Cancel event" confirmLabel="Cancel event" message={`Cancel "${cancelling.name}"? Registered students will be notified.`}
        onConfirm={() => run((s) => s.cancelEvent(cancelling.id, user), 'Event cancelled')} onClose={() => setCancelling(null)} />}
      {deleting && <ConfirmationDialog title="Delete event" message={`Delete "${deleting.name}" and its registrations?`} onConfirm={remove} onClose={() => setDeleting(null)} />}
    </>
  )
}
