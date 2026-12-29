import { Bell, CheckCheck, Trash2 } from 'lucide-react'
import { useData } from '../context/DataContext'
import { useAuth } from '../features/auth/AuthContext'
import { formatDate, myNotifications } from '../services/access'
import EmptyState from './EmptyState'

export default function NotificationPanel({ limit }) {
  const { db, run } = useData()
  const { user } = useAuth()
  const all = myNotifications(db, user)
  const list = limit ? all.slice(0, limit) : all
  const unread = all.some((n) => !n.readBy.includes(user.id))

  if (!list.length) return <EmptyState title="No notifications" />

  return (
    <div className="notifications">
      {unread && (
        <button className="link-btn" onClick={() => run((s) => s.markRead(user), 'All notifications marked as read')}>
          <CheckCheck size={15} />Mark all as read
        </button>
      )}
      <ul>
        {list.map((n) => {
          const isUnread = !n.readBy.includes(user.id)
          return (
            <li key={n.id} className={isUnread ? 'unread' : ''}>
              <Bell size={16} />
              <div>
                <strong>{n.title}</strong>
                <span>{n.message}</span>
                <small>{formatDate(n.date)}</small>
              </div>
              {isUnread && <button className="link-btn" onClick={() => run((s) => s.markRead(user, n.id))}>Mark read</button>}
              {!limit && <button className="icon-btn" aria-label="Delete notification" title="Dismiss" onClick={() => run((s) => s.deleteNotification(n.id), 'Notification removed')}><Trash2 size={15} /></button>}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
