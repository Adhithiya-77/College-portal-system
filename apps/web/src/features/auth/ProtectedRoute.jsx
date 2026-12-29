import { Link, Navigate, useLocation } from 'react-router-dom'
import { ShieldAlert } from 'lucide-react'
import LoadingSpinner from '../../components/LoadingSpinner'
import NotAllowedPage from '../../pages/NotAllowedPage'
import { useAuth } from './AuthContext'
import { useData } from '../../context/DataContext'

export default function ProtectedRoute({ role, allowForcedPasswordChange = false, children }) {
  const { user, status, authReason, retryAuth } = useAuth()
  const { loading: dataLoading, error: dataError, reload } = useData()
  const location = useLocation()

  if (status === 'loading') {
    return <LoadingSpinner label="Checking session…" />
  }

  if (status === 'error') {
    return (
      <div className="not-allowed">
        <ShieldAlert size={42} />
        <h1>Session verification failed</h1>
        <p>Unable to reach the authentication server. Please ensure the backend is running.</p>
        <div className="actions" style={{ justifyContent: 'center', marginTop: 16 }}>
          <button className="btn btn-gold" onClick={retryAuth}>Retry verification</button>
          <Link className="btn" to="/">Go to sign in</Link>
        </div>
      </div>
    )
  }

  if (status !== 'authenticated' || !user) {
    return <Navigate to="/" replace state={{ from: location.pathname, reason: authReason }} />
  }

  if (user.mustChangePassword && !allowForcedPasswordChange) {
    return <Navigate to="/change-password" replace />
  }

  if (!user.mustChangePassword && allowForcedPasswordChange) {
    return <Navigate to={`/${user.role}/dashboard`} replace />
  }

  if (allowForcedPasswordChange) {
    return children
  }

  if (role && user.role !== role) {
    return <NotAllowedPage />
  }

  if (dataLoading) {
    return <LoadingSpinner label="Loading portal…" />
  }

  if (dataError) {
    return (
      <div className="not-allowed">
        <ShieldAlert size={42} />
        <h1>Could not load portal data</h1>
        <p>{dataError}</p>
        <button className="btn btn-gold" onClick={reload}>Retry</button>
      </div>
    )
  }

  return children
}
