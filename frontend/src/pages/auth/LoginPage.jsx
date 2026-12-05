import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { Eye, EyeOff, Lock, User } from 'lucide-react'
import Logo from '../../components/Logo'
import Modal from '../../components/Modal'
import RecordForm from '../../components/RecordForm'
import { useAuth } from '../../context/AuthContext'
import { useData } from '../../context/DataContext'

const remembered = () => { try { return localStorage.getItem('cc_login_id') || '' } catch { return '' } }

export default function LoginPage() {
  const { user, login } = useAuth()
  const { run } = useData()
  const navigate = useNavigate()
  const [loginId, setLoginId] = useState(remembered)
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(() => !!remembered())
  const [show, setShow] = useState(false)
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const [forgot, setForgot] = useState(false)

  if (user) return <Navigate to={`/${user.role}/dashboard`} replace />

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
      if (remember) localStorage.setItem('cc_login_id', loginId.trim())
      else localStorage.removeItem('cc_login_id')
      navigate(`/${signedIn.role}/dashboard`, { replace: true })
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
        <form className="login-form" onSubmit={submit} noValidate>
          <div className="login-mobile-logo"><Logo /></div>
          <h1>Sign in</h1>
          <p className="muted">Use your Register Number, Employee ID or Admin ID.</p>
          {errors.form && <div className="alert" role="alert">{errors.form}</div>}

          <div className="field">
            <label htmlFor="loginId">Login ID</label>
            <div className="input-icon">
              <User size={17} />
              <input id="loginId" autoComplete="username" value={loginId} aria-invalid={!!errors.loginId} onChange={(e) => setLoginId(e.target.value)} />
            </div>
            {errors.loginId && <small className="error">{errors.loginId}</small>}
          </div>

          <div className="field">
            <label htmlFor="password">Password</label>
            <div className="input-icon">
              <Lock size={17} />
              <input id="password" type={show ? 'text' : 'password'} autoComplete="current-password" value={password} aria-invalid={!!errors.password} onChange={(e) => setPassword(e.target.value)} />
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
        </form>
      </section>

      {forgot && (
        <Modal title="Forgot password" onClose={() => setForgot(false)}>
          <p className="muted">Enter your Login ID. A reset request will be sent to the administrator.</p>
          <RecordForm fields={[{ name: 'loginId', label: 'Login ID', wide: true }]} initial={{ loginId }} submitLabel="Send request"
            onCancel={() => setForgot(false)}
            onSubmit={async (v) => {
              const ok = await run(async (s) => { await s.requestPasswordReset(v.loginId); return s.fetchAll() }, 'Reset request sent to the administrator')
              if (ok) setForgot(false)
            }} />
        </Modal>
      )}
    </main>
  )
}
