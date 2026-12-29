import { Link } from 'react-router-dom'

export default function StatCard({ label, value, icon: Icon, to }) {
  const body = (
    <>
      <span className="stat-icon"><Icon size={22} /></span>
      <div>
        <strong>{value}</strong>
        <span>{label}</span>
      </div>
    </>
  )
  return to ? <Link className="card stat" to={to}>{body}</Link> : <div className="card stat">{body}</div>
}
