import { CalendarDays, Clock, MapPin, Users } from 'lucide-react'
import { useData } from '../context/DataContext'
import { deptCode, formatDate, formatTime, today } from '../services/access'

export function eventStatus(db, event, studentId) {
  const count = db.registrations.filter((r) => r.eventId === event.id).length
  const registered = db.registrations.some((r) => r.eventId === event.id && r.studentId === studentId)
  let label = 'Open'
  if (event.status === 'cancelled') label = 'Cancelled'
  else if (event.date < today()) label = registered ? 'Attended / Closed' : 'Closed'
  else if (registered) label = 'Registered'
  else if (count >= event.capacity) label = 'Full'
  return { count, registered, label, upcoming: event.status !== 'cancelled' && event.date >= today() }
}

export const statusClass = (label) =>
  ({ Registered: 'badge-green', Open: 'badge-gold', Cancelled: 'badge-red' }[label] || 'badge-grey')

export default function EventCard({ event, studentId, children }) {
  const { db } = useData()
  const { count, label } = eventStatus(db, event, studentId)
  return (
    <article className="card event">
      <img src={event.image} alt="" />
      <div className="event-body">
        <header>
          <h3>{event.name}</h3>
          <span className={`badge ${statusClass(label)}`}>{label}</span>
        </header>
        <p>{event.description}</p>
        <ul className="meta stacked">
          <li><CalendarDays size={14} />{formatDate(event.date)}</li>
          <li><Clock size={14} />{formatTime(event.time)}</li>
          <li><MapPin size={14} />{event.venue}</li>
          <li><Users size={14} />{event.organizer} · {deptCode(db, event.departmentId)}</li>
        </ul>
        <small className="muted">{count} of {event.capacity} seats filled</small>
        {children && <div className="actions">{children}</div>}
      </div>
    </article>
  )
}
