import { NavLink } from 'react-router-dom'
import { LogOut, X } from 'lucide-react'
import Logo from './Logo'
import { ROLES } from '../data/constants'

export default function Sidebar({ role, items, onNavigate, onLogout }) {
  return (
    <aside className="sidebar">
      <div className="sidebar-head">
        <Logo small />
        <button className="icon-btn sidebar-close" onClick={onNavigate} aria-label="Close menu"><X size={18} /></button>
      </div>
      <span className="role-tag">{ROLES[role]} Portal</span>
      <nav>
        {items.map(({ path, label, icon: Icon }) => (
          <NavLink key={path} to={`/${role}/${path}`} onClick={onNavigate} title={label}>
            <Icon size={18} /><span>{label}</span>
          </NavLink>
        ))}
      </nav>
      <button className="logout" onClick={onLogout} title="Logout"><LogOut size={18} /><span>Logout</span></button>
    </aside>
  )
}
