import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { Eye, EyeOff, Lock, LogOut } from 'lucide-react'
import Logo from '../../components/Logo'
import { useAuth } from '../../context/AuthContext'
import * as authService from '../../services/authService'
import { PASSWORD_HINT, validatePasswordStrength } from '../../utils/passwordPolicy'

export default function ForcePasswordChangePage() {
  const { user, logout, refreshUser } = useAuth()
  const navigate = useNavigate()
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [show, setShow] = useState({ cur: false, next: false, conf: false })
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)

  if (!user) return <Navigate to="/" replace />
  if (!user.mustChangePassword) return <Navigate to={`/${user.role}/dashboard`} replace />

  const submit = async (e) => {
    e.preventDefault()
    const found = {}
    if (!currentPassword) found.currentPassword = 'Enter your temporary/current password.'
    const strengthErr = validatePasswordStrength(newPassword)
    if (strengthErr) found.newPassword = strengthErr
    if (!confirmPassword) found.confirmPassword = 'Confirm your new password.'
    else if (confirmPassword !== newPassword) found.confirmPassword = 'Passwords do not match.'

    setErrors(found)
    if (Object.keys(found).length) return

    setBusy(true)
    try {
      await authService.changePassword(currentPassword, newPassword, confirmPassword)
      const updated = await refreshUser()
      navigate(`/${(updated || user).role}/dashboard`, { replace: true })
    } catch (err) {
      setErrors({ form: err.response?.data?.message || err.message })
      setBusy(false)
    }
  }

  const handleLogout = async () => {
    await logout()
    navigate('/', { replace: true })
  }

  return (
    <main className="login">
      <section className="login-brand">
        <Logo />
        <div>
          <h2>Password Update Required</h2>
          <p>For your account security, replace your temporary initial password with a personal password before accessing your portal.</p>
        </div>
        <small>{PASSWORD_HINT}</small>
      </section>
      <section className="login-main">
        <form className="login-form" onSubmit={submit} autoComplete="off" noValidate>
          <div className="login-mobile-logo"><Logo /></div>
          <h1>Change password</h1>
          <p className="muted">Signed in as <strong>{user.name}</strong> ({user.loginId})</p>
          {errors.form && <div className="alert" role="alert">{errors.form}</div>}

          <div className="field">
            <label htmlFor="curPass">Temporary / Current Password</label>
            <div className="input-icon">
              <Lock size={17} />
              <input id="curPass" type={show.cur ? 'text' : 'password'} autoComplete="current-password" value={currentPassword} aria-invalid={!!errors.currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} />
              <button type="button" onClick={() => setShow((s) => ({ ...s, cur: !s.cur }))} aria-label={show.cur ? 'Hide password' : 'Show password'}>
                {show.cur ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
            {errors.currentPassword && <small className="error">{errors.currentPassword}</small>}
          </div>

          <div className="field">
            <label htmlFor="newPass">New Password</label>
            <div className="input-icon">
              <Lock size={17} />
              <input id="newPass" type={show.next ? 'text' : 'password'} autoComplete="new-password" value={newPassword} aria-invalid={!!errors.newPassword} onChange={(e) => setNewPassword(e.target.value)} />
              <button type="button" onClick={() => setShow((s) => ({ ...s, next: !s.next }))} aria-label={show.next ? 'Hide password' : 'Show password'}>
                {show.next ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
            {errors.newPassword ? <small className="error">{errors.newPassword}</small> : <small className="muted">{PASSWORD_HINT}</small>}
          </div>

          <div className="field">
            <label htmlFor="confPass">Confirm New Password</label>
            <div className="input-icon">
              <Lock size={17} />
              <input id="confPass" type={show.conf ? 'text' : 'password'} autoComplete="new-password" value={confirmPassword} aria-invalid={!!errors.confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} />
              <button type="button" onClick={() => setShow((s) => ({ ...s, conf: !s.conf }))} aria-label={show.conf ? 'Hide password' : 'Show password'}>
                {show.conf ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
            {errors.confirmPassword && <small className="error">{errors.confirmPassword}</small>}
          </div>

          <button className="btn btn-gold btn-block" disabled={busy}>{busy ? 'Updating…' : 'Set new password'}</button>

          <div className="login-options" style={{ marginTop: 14 }}>
            <button type="button" className="link-btn" onClick={handleLogout}><LogOut size={15} />Sign out</button>
          </div>
        </form>
      </section>
    </main>
  )
}
