import { useState } from 'react'
import { CalendarDays, Users } from 'lucide-react'
import PageHeader from '../../components/PageHeader'
import SearchBar from '../../components/SearchBar'
import EmptyState from '../../components/EmptyState'
import { matches } from '../../components/management/useCrud'
import { useAuth } from '../../features/auth/AuthContext'
import { useData } from '../../context/DataContext'
import { deptCode, formatDate, openTo } from '../../services/access'

export default function ClubActivities() {
  const { user } = useAuth()
  const { db, run } = useData()
  const [query, setQuery] = useState('')
  const clubs = openTo(db.clubs, user).filter((c) => matches(query, c.name, c.activityTitle))
  const memberships = db.clubMembers || []

  return (
    <>
      <PageHeader title="Club Activities" subtitle="College-wide and department clubs" />
      <div className="toolbar"><SearchBar value={query} onChange={setQuery} placeholder="Search clubs or activities" /></div>
      {clubs.length ? (
        <div className="cards">
          {clubs.map((c) => {
            const members = memberships.filter((m) => m.clubId === c.id)
            const joined = members.some((m) => m.userId === user.id)
            return (
              <article key={c.id} className="card pad club">
                <span className="badge badge-green">{deptCode(db, c.departmentId)}</span>
                <h3>{c.name}</h3>
                <p>{c.description}</p>
                <div className="activity"><CalendarDays size={16} /><div><strong>{c.activityTitle}</strong><span>{formatDate(c.activityDate)}</span></div></div>
                <small className="muted"><Users size={13} /> {members.length} members · Coordinator: {c.coordinator}</small>
                <div className="actions">
                  {joined ? (
                    <button className="btn btn-sm btn-danger-outline" onClick={() => run((s) => s.leaveClub(c.id, user.id), `Left ${c.name}`)}>
                      Leave club
                    </button>
                  ) : (
                    <button className="btn btn-sm btn-gold" onClick={() => run((s) => s.joinClub(c.id, user.id), `Joined ${c.name}`)}>
                      Join club
                    </button>
                  )}
                </div>
              </article>
            )
          })}
        </div>
      ) : <div className="card"><EmptyState title="No clubs found" /></div>}
    </>
  )
}
