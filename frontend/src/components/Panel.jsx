import { Link } from 'react-router-dom'

export default function Panel({ title, to, children, className = '' }) {
  return (
    <section className={`card panel ${className}`}>
      <header>
        <h2>{title}</h2>
        {to && <Link to={to}>View all</Link>}
      </header>
      {children}
    </section>
  )
}
