import { useEffect, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { ArrowRight, BookOpen, CalendarDays, Eye, EyeOff, Lock, Megaphone, User } from 'lucide-react'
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
    <main className="login-sign-in">
      <Logo />
      <form className="login-form" onSubmit={submit} autoComplete="off" noValidate>
        <h1>Sign in</h1>
        <p className="login-hint">Student register number, Faculty, HOD or Admin ID.</p>
        {sessionNotice && !errors.form && <div className="alert" role="status">{sessionNotice}</div>}
        {errors.form && <div className="alert" role="alert">{errors.form}</div>}

        <div className="field">
          <label htmlFor="loginId">Login ID</label>
          <div className="input-icon">
            <User size={20} aria-hidden="true" />
            <input id="loginId" name="loginId" autoComplete="off" value={loginId} aria-invalid={!!errors.loginId} aria-describedby={errors.loginId ? 'loginId-error' : undefined} onChange={(e) => setLoginId(e.target.value)} />
          </div>
          {errors.loginId && <small id="loginId-error" className="error" role="alert">{errors.loginId}</small>}
        </div>

        <div className="field">
          <label htmlFor="password">Password</label>
          <div className="input-icon">
            <Lock size={20} aria-hidden="true" />
            <input id="password" name="password" type={show ? 'text' : 'password'} autoComplete="new-password" value={password} aria-invalid={!!errors.password} aria-describedby={errors.password ? 'password-error' : undefined} onChange={(e) => setPassword(e.target.value)} />
            <button type="button" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'}>
              {show ? <EyeOff size={20} /> : <Eye size={20} />}
            </button>
          </div>
          {errors.password && <small id="password-error" className="error" role="alert">{errors.password}</small>}
        </div>

        <div className="login-options">
          <label><input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />Remember me</label>
          <button type="button" className="link-btn" onClick={() => setForgot(true)}>Forgot password?</button>
        </div>

        <button type="submit" className="btn btn-block" disabled={busy}>
          {busy ? 'Signing in…' : 'Sign in'}
          <ArrowRight size={18} aria-hidden="true" />
        </button>

        <div className="login-links">
          <Link to="/activate-account" className="link-btn">Activate student account</Link>
          <Link to="/reset-password" className="link-btn">Have a reset token?</Link>
        </div>
      </form>

      <section className="login-welcome" aria-labelledby="welcome-heading">
        <h2 id="welcome-heading">Welcome to CampusConnect</h2>
        <ul>
          <li>
            <Megaphone size={20} aria-hidden="true" />
            <span><strong>Announcements</strong> · Read updates from your college and department.</span>
          </li>
          <li>
            <BookOpen size={20} aria-hidden="true" />
            <span><strong>Academic records</strong> · Check your class and semester details.</span>
          </li>
          <li>
            <CalendarDays size={20} aria-hidden="true" />
            <span><strong>Clubs and events</strong> · Explore campus activities and register for events.</span>
          </li>
        </ul>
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
