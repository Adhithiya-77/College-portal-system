import { Link } from 'react-router-dom'
import { ShieldAlert } from 'lucide-react'
import { useAuth } from '../features/auth/AuthContext'

export default function NotAllowedPage({ title = 'Access denied', message = 'Your role does not have permission to open this page.' }) {
  const { user } = useAuth()
  return (
    <div className="not-allowed">
      <ShieldAlert size={42} />
      <h1>{title}</h1>
      <p>{message}</p>
      <Link className="btn btn-gold" to={user ? `/${user.role}/dashboard` : '/'}>Go to my dashboard</Link>
    </div>
  )
}
