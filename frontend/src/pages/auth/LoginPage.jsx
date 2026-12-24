import { useEffect, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { Eye, EyeOff, Lock, User } from 'lucide-react'
import Logo from '../../components/Logo'
import Modal from '../../components/Modal'
import RecordForm from '../../components/RecordForm'
import LoadingSpinner from '../../components/LoadingSpinner'
import { useAuth } from '../../context/AuthContext'
import { useData } from '../../context/DataContext'

const REMEMBER_ID_KEY = 'cc_remember_login_id'

const getRememberedLoginId = () => {
  try {
    // Clean up legacy cc_login_id key so stale IDs like ADM001 are not prefilled.
    localStorage.removeItem('cc_login_id')
    return localStorage.getItem(REMEMBER_ID_KEY) || ''
  } catch {
    return ''
  }
}

export default function LoginPage() {
  const { user, status, authReason, login } = useAuth()
  const { run } = useData()
  const navigate = useNavigate()
  const location = useLocation()
  const [loginId, setLoginId] = useState('')
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(false)
  const [show, setShow] = useState(false)
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const [forgot, setForgot] = useState(false)

  useEffect(() => {
    const savedId = getRememberedLoginId()
    if (savedId) {
      setLoginId(savedId)
      setRemember(true)
    }
  }, [])

  if (status === 'loading') {
    return <LoadingSpinner label="Checking session…" />
  }

  if (status === 'authenticated' && user) {
    return <Navigate to={user.mustChangePassword ? '/change-password' : `/${user.role}/dashboard`} replace />
  }

  const sessionNotice =
    location.state?.reason === 'expired' || authReason === 'expired'
      ? 'Your session has expired or was signed out. Please sign in again.'
      : status === 'error'
        ? 'Unable to verify session with the server. Please ensure the backend is running.'
        : ''

  const submit = async (e) => {
    e.preventDefault()
    const found = {}
    if (!loginId.trim()) found.loginId = 'Enter your Login ID.'
    if (!password) found.password = 'Enter your password.'
    else if (password.length < 6) found.password = 'Password must be at least 6 characters.'
    setErrors(found)
    if (Object.keys(found).length) return
    setBusy(true)
    try {
      const signedIn = await login(loginId, password, remember)
      if (remember) localStorage.setItem(REMEMBER_ID_KEY, loginId.trim())
      else localStorage.removeItem(REMEMBER_ID_KEY)
      navigate(signedIn.mustChangePassword ? '/change-password' : `/${signedIn.role}/dashboard`, { replace: true })
    } catch (err) {
      setErrors({ form: err.response?.data?.message || err.message })
      setBusy(false)
    }
  }

  return (
    <main className="login">
      <section className="login-brand">
        <Logo />
        <div>
          <h2>College Management Portal</h2>
          <p>Announcements, clubs, events and academic records in one place for students, faculty and administration.</p>
        </div>
        <small>Authorised users only</small>
      </section>
      <section className="login-main">
        <form className="login-form" onSubmit={submit} autoComplete="off" noValidate>
          <div className="login-mobile-logo"><Logo /></div>
          <h1>Sign in</h1>
          <p className="muted">Use your student register number, Faculty ID, HOD ID or Admin ID.</p>
          {sessionNotice && !errors.form && <div className="alert" role="status">{sessionNotice}</div>}
          {errors.form && <div className="alert" role="alert">{errors.form}</div>}

          <div className="field">
            <label htmlFor="loginId">Login ID</label>
            <div className="input-icon">
              <User size={17} />
              <input id="loginId" name="loginId" autoComplete="off" value={loginId} aria-invalid={!!errors.loginId} onChange={(e) => setLoginId(e.target.value)} />
            </div>
            {errors.loginId && <small className="error">{errors.loginId}</small>}
          </div>

          <div className="field">
            <label htmlFor="password">Password</label>
            <div className="input-icon">
              <Lock size={17} />
              <input id="password" name="password" type={show ? 'text' : 'password'} autoComplete="new-password" value={password} aria-invalid={!!errors.password} onChange={(e) => setPassword(e.target.value)} />
              <button type="button" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'}>
                {show ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
            {errors.password && <small className="error">{errors.password}</small>}
          </div>

          <div className="login-options">
            <label><input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />Remember me</label>
            <button type="button" className="link-btn" onClick={() => setForgot(true)}>Forgot password?</button>
          </div>

          <button className="btn btn-gold btn-block" disabled={busy}>{busy ? 'Signing in…' : 'Login'}</button>

          <div className="login-options" style={{ marginTop: 12 }}>
            <Link to="/activate-account" className="link-btn">Activate student account</Link>
            <Link to="/reset-password" className="link-btn">Have a reset token?</Link>
          </div>
        </form>
      </section>

      {forgot && (
        <Modal title="Forgot password" onClose={() => setForgot(false)}>
          <p className="muted">Enter your Login ID. A reset request will be sent to the administrator.</p>
          <RecordForm fields={[{ name: 'loginId', label: 'Login ID', wide: true }]} initial={{ loginId }} submitLabel="Send request"
            onCancel={() => setForgot(false)}
            onSubmit={async (v) => {
              const ok = await run((s) => s.requestPasswordReset(v.loginId), 'Reset request sent to the administrator')
              if (ok) setForgot(false)
            }} />
        </Modal>
      )}
    </main>
  )
}
