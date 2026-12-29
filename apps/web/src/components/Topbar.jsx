import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Bell, Menu } from 'lucide-react'
import NotificationPanel from './NotificationPanel'
import { initialsOf } from './ProfileCard'
import { useAuth } from '../features/auth/AuthContext'
import { useData } from '../context/DataContext'
import { deptCode, unreadCount } from '../services/access'

export default function Topbar({ onMenu }) {
  const { user } = useAuth()
  const { db } = useData()
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  const { pathname } = useLocation()
  const unread = unreadCount(db, user)
  const profilePath = `/${user.role}/${user.role === 'admin' ? 'settings' : 'profile'}`

  useEffect(() => setOpen(false), [pathname])
  useEffect(() => {
    const outside = (e) => !ref.current.contains(e.target) && setOpen(false)
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [])

  return (
    <header className="topbar">
      <button className="icon-btn" onClick={onMenu} aria-label="Toggle menu"><Menu size={20} /></button>
      <span className="topbar-title">{user.role === 'admin' ? 'College Administration' : user.departmentId ? `${deptCode(db, user.departmentId)} Department` : 'No department assigned'}</span>
      <div className="topbar-right">
        <div className="bell" ref={ref}>
          <button className="icon-btn" onClick={() => setOpen(!open)} aria-label={`Notifications, ${unread} unread`} aria-expanded={open}>
            <Bell size={19} />{unread > 0 && <span className="count">{unread}</span>}
          </button>
          {open && (
            <div className="card dropdown">
              <NotificationPanel limit={4} />
              <Link className="dropdown-all" to={`/${user.role}/notifications`}>View all notifications</Link>
            </div>
          )}
        </div>
        <Link to={profilePath} className="user-chip">
          <span className="avatar">{initialsOf(user.name)}</span>
          <span><strong>{user.name}</strong><small>{user.loginId}</small></span>
        </Link>
      </div>
    </header>
  )
}
