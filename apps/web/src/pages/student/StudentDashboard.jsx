import { Bell, CalendarCheck, CalendarDays, Megaphone } from 'lucide-react'
import PageHeader from '../../components/PageHeader'
import StatCard from '../../components/StatCard'
import Panel from '../../components/Panel'
import EmptyState from '../../components/EmptyState'
import AnnouncementCard from '../../components/AnnouncementCard'
import NotificationPanel from '../../components/NotificationPanel'
import { useAuth } from '../../features/auth/AuthContext'
import { useData } from '../../context/DataContext'
import { formatDate, formatTime, isUpcoming, openTo, unreadCount, visibleAnnouncements } from '../../services/access'

export default function StudentDashboard() {
  const { user } = useAuth()
  const { db } = useData()
  const announcements = visibleAnnouncements(db, user)
  const upcoming = openTo(db.events, user).filter(isUpcoming).sort((a, b) => a.date.localeCompare(b.date))
  const registered = db.registrations.filter((r) => r.studentId === user.id)
  const important = announcements.filter((a) => a.important)
  const clubs = openTo(db.clubs, user).sort((a, b) => a.activityDate.localeCompare(b.activityDate))

  return (
    <>
      <PageHeader title={`Welcome, ${user.name}`} subtitle="Here is what is happening on campus" />
      <div className="stats">
        <StatCard label="Total Announcements" value={announcements.length} icon={Megaphone} to="/student/announcements" />
        <StatCard label="Upcoming Events" value={upcoming.length} icon={CalendarDays} to="/student/events" />
        <StatCard label="Registered Events" value={registered.length} icon={CalendarCheck} to="/student/registrations" />
        <StatCard label="Unread Notifications" value={unreadCount(db, user)} icon={Bell} to="/student/notifications" />
      </div>
      <div className="grid-2">
        <Panel title="Recent Announcements" to="/student/announcements">
          {announcements.length ? announcements.slice(0, 3).map((a) => <AnnouncementCard key={a.id} item={a} compact />) : <EmptyState />}
        </Panel>
        <Panel title="Upcoming Events" to="/student/events">
          {upcoming.length ? (
            <ul className="rows">
              {upcoming.slice(0, 4).map((e) => (
                <li key={e.id}><img src={e.image} alt="" /><div><strong>{e.name}</strong><span>{formatDate(e.date)} · {formatTime(e.time)} · {e.venue}</span></div></li>
              ))}
            </ul>
          ) : <EmptyState title="No upcoming events" />}
        </Panel>
        <Panel title="Important Notices">
          {important.length ? (
            <ul className="rows">
              {important.slice(0, 4).map((a) => <li key={a.id} className="notice"><div><strong>{a.title}</strong><span>{a.authorName} · {formatDate(a.date)}</span></div></li>)}
            </ul>
          ) : <EmptyState title="No important notices" />}
        </Panel>
        <Panel title="Club Activities" to="/student/clubs">
          {clubs.length ? (
            <ul className="rows">
              {clubs.slice(0, 4).map((c) => <li key={c.id}><div><strong>{c.activityTitle}</strong><span>{c.name} · {formatDate(c.activityDate)}</span></div></li>)}
            </ul>
          ) : <EmptyState title="No club activities" />}
        </Panel>
        <Panel title="Recent Notifications" to="/student/notifications" className="span-2"><NotificationPanel limit={4} /></Panel>
      </div>
    </>
  )
}
