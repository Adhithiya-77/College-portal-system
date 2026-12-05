import { useState } from 'react'
import { CalendarDays } from 'lucide-react'
import PageHeader from '../../components/PageHeader'
import SearchBar from '../../components/SearchBar'
import EmptyState from '../../components/EmptyState'
import { matches } from '../../components/management/useCrud'
import { useAuth } from '../../context/AuthContext'
import { useData } from '../../context/DataContext'
import { deptCode, formatDate, openTo } from '../../services/access'

export default function ClubActivities() {
  const { user } = useAuth()
  const { db } = useData()
  const [query, setQuery] = useState('')
  const clubs = openTo(db.clubs, user).filter((c) => matches(query, c.name, c.activityTitle))
  return (
    <>
      <PageHeader title="Club Activities" subtitle="College-wide and department clubs" />
      <div className="toolbar"><SearchBar value={query} onChange={setQuery} placeholder="Search clubs or activities" /></div>
      {clubs.length ? (
        <div className="cards">
          {clubs.map((c) => (
            <article key={c.id} className="card pad club">
              <span className="badge badge-green">{deptCode(db, c.departmentId)}</span>
              <h3>{c.name}</h3>
              <p>{c.description}</p>
              <div className="activity"><CalendarDays size={16} /><div><strong>{c.activityTitle}</strong><span>{formatDate(c.activityDate)}</span></div></div>
              <small className="muted">Coordinator: {c.coordinator}</small>
            </article>
          ))}
        </div>
      ) : <div className="card"><EmptyState title="No clubs found" /></div>}
    </>
  )
}
