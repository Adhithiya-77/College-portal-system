import { Building2, CalendarDays, Pencil, Trash2, User, Users } from 'lucide-react'
import { useData } from '../context/DataContext'
import { audienceLabel, deptCode, formatDate } from '../services/access'

export default function AnnouncementCard({ item, onEdit, onDelete, compact }) {
  const { db } = useData()
  return (
    <article className={`card announcement ${item.important ? 'important' : ''}`}>
      <header>
        <h3>{item.title}</h3>
        {item.important && <span className="badge badge-gold">Important</span>}
      </header>
      <p className={compact ? 'clamp' : ''}>{item.description}</p>
      <ul className="meta">
        <li title="Published by"><User size={14} />{item.authorName}</li>
        <li title="Department"><Building2 size={14} />{deptCode(db, item.departmentId)}</li>
        <li title="Date"><CalendarDays size={14} />{formatDate(item.date)}</li>
        <li title="Target audience"><Users size={14} />{audienceLabel(db, item.target)}</li>
      </ul>
      {(onEdit || onDelete) && (
        <div className="actions">
          {onEdit && <button className="btn btn-sm" onClick={() => onEdit(item)}><Pencil size={14} />Edit</button>}
          {onDelete && <button className="btn btn-sm btn-danger-outline" onClick={() => onDelete(item)}><Trash2 size={14} />Delete</button>}
        </div>
      )}
    </article>
  )
}
