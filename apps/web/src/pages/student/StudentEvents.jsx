import { useState } from 'react'
import PageHeader from '../../components/PageHeader'
import SearchBar from '../../components/SearchBar'
import EventCard, { eventStatus } from '../../components/EventCard'
import EmptyState from '../../components/EmptyState'
import ConfirmationDialog from '../../components/ConfirmationDialog'
import { matches } from '../../components/management/useCrud'
import { useAuth } from '../../features/auth/AuthContext'
import { useData } from '../../context/DataContext'
import { isUpcoming, openTo } from '../../services/access'

// mine = false: upcoming events. mine = true: the student's registrations.
export default function StudentEvents({ mine = false }) {
  const { user } = useAuth()
  const { db, run } = useData()
  const [query, setQuery] = useState('')
  const [cancelling, setCancelling] = useState(null)

  const events = openTo(db.events, user)
    .filter((e) => (mine ? eventStatus(db, e, user.id).registered : isUpcoming(e)))
    .filter((e) => matches(query, e.name, e.venue, e.organizer))
    .sort((a, b) => a.date.localeCompare(b.date))

  return (
    <>
      <PageHeader title={mine ? 'My Registrations' : 'Upcoming Events'} subtitle={mine ? 'Events you have signed up for' : 'Register for events open to you'} />
      <div className="toolbar"><SearchBar value={query} onChange={setQuery} placeholder="Search events" /></div>
      {events.length ? (
        <div className="cards">
          {events.map((e) => {
            const s = eventStatus(db, e, user.id)
            return (
              <EventCard key={e.id} event={e} studentId={user.id}>
                {s.upcoming && s.registered && <button className="btn btn-sm btn-danger-outline" onClick={() => setCancelling(e)}>Cancel registration</button>}
                {s.upcoming && !s.registered && (
                  <button className="btn btn-sm btn-gold" disabled={s.label === 'Full'} onClick={() => run((api) => api.registerForEvent(e.id, user.id), `Registered for ${e.name}`)}>
                    {s.label === 'Full' ? 'Event full' : 'Register'}
                  </button>
                )}
              </EventCard>
            )
          })}
        </div>
      ) : <div className="card"><EmptyState title={mine ? 'No registrations yet' : 'No upcoming events'} hint={mine ? 'Register from Upcoming Events.' : undefined} /></div>}
      {cancelling && <ConfirmationDialog title="Cancel registration" confirmLabel="Cancel registration" message={`Withdraw from "${cancelling.name}"?`}
        onConfirm={() => run((s) => s.cancelRegistration(cancelling.id, user.id), 'Registration cancelled')} onClose={() => setCancelling(null)} />}
    </>
  )
}
