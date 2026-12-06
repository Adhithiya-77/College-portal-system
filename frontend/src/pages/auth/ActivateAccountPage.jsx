import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Eye, EyeOff, KeyRound, Lock } from 'lucide-react'
import Logo from '../../components/Logo'
import * as authService from '../../services/authService'
import { PASSWORD_HINT, validatePasswordStrength } from '../../utils/passwordPolicy'

export default function ActivateAccountPage({ mode = 'activate' }) {
  const [params] = useSearchParams()
  const isReset = mode === 'reset'
  const [token, setToken] = useState(() => params.get('token') || '')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPass, setShowPass] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const [doneMessage, setDoneMessage] = useState('')

  const submit = async (e) => {
    e.preventDefault()
    const found = {}
    if (!token.trim()) found.token = `${isReset ? 'Reset' : 'Activation'} token is required.`
    const strengthErr = validatePasswordStrength(password)
    if (strengthErr) found.password = strengthErr
    if (!confirmPassword) found.confirmPassword = 'Confirm your password.'
    else if (confirmPassword !== password) found.confirmPassword = 'Passwords do not match.'

    setErrors(found)
    if (Object.keys(found).length) return

    setBusy(true)
    try {
      const res = isReset
        ? await authService.resetPassword({ token: token.trim(), password, confirmPassword })
        : await authService.activateAccount({ token: token.trim(), password, confirmPassword })
      setDoneMessage(res?.message || (isReset ? 'Password reset successfully.' : 'Account activated successfully.'))
      setPassword('')
      setConfirmPassword('')
    } catch (err) {
      setErrors({ form: err.response?.data?.message || err.message })
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="login">
      <section className="login-brand">
        <Logo />
        <div>
          <h2>{isReset ? 'Password Reset' : 'Student Account Activation'}</h2>
          <p>{isReset ? 'Enter your single-use reset token to set a new password.' : 'Verify your activation token and create your personal CampusConnect password.'}</p>
        </div>
        <small>{PASSWORD_HINT}</small>
      </section>
      <section className="login-main">
        <form className="login-form" onSubmit={submit} autoComplete="off" noValidate>
          <div className="login-mobile-logo"><Logo /></div>
          <h1>{isReset ? 'Reset password' : 'Activate account'}</h1>
          <p className="muted">
            {isReset ? 'Use the reset token issued by your administrator.' : 'Use the activation token issued by your department or administrator.'}
          </p>

          {doneMessage && (
            <div className="badge badge-green" role="status" style={{ display: 'block', padding: '12px', margin: '12px 0' }}>
              {doneMessage}{' '}
              <Link to="/" style={{ marginLeft: 6, fontWeight: 700 }}>Sign in now</Link>
            </div>
          )}
          {errors.form && <div className="alert" role="alert">{errors.form}</div>}

          <div className="field">
            <label htmlFor="token">{isReset ? 'Reset Token' : 'Activation Token'}</label>
            <div className="input-icon">
              <KeyRound size={17} />
              <input id="token" name="token" value={token} aria-invalid={!!errors.token} onChange={(e) => setToken(e.target.value)} />
            </div>
            {errors.token && <small className="error">{errors.token}</small>}
          </div>

          <div className="field">
            <label htmlFor="newPassword">New Password</label>
            <div className="input-icon">
              <Lock size={17} />
              <input id="newPassword" type={showPass ? 'text' : 'password'} autoComplete="new-password" value={password} aria-invalid={!!errors.password} onChange={(e) => setPassword(e.target.value)} />
              <button type="button" onClick={() => setShowPass((s) => !s)} aria-label={showPass ? 'Hide password' : 'Show password'}>
                {showPass ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
            {errors.password ? <small className="error">{errors.password}</small> : <small className="muted">{PASSWORD_HINT}</small>}
          </div>

          <div className="field">
            <label htmlFor="confirmPassword">Confirm Password</label>
            <div className="input-icon">
              <Lock size={17} />
              <input id="confirmPassword" type={showConfirm ? 'text' : 'password'} autoComplete="new-password" value={confirmPassword} aria-invalid={!!errors.confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} />
              <button type="button" onClick={() => setShowConfirm((s) => !s)} aria-label={showConfirm ? 'Hide password' : 'Show password'}>
                {showConfirm ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
            {errors.confirmPassword && <small className="error">{errors.confirmPassword}</small>}
          </div>

          <button className="btn btn-gold btn-block" disabled={busy || !!doneMessage}>
            {busy ? 'Submitting…' : isReset ? 'Reset password' : 'Activate account'}
          </button>

          <div className="login-options" style={{ marginTop: 14 }}>
            <Link to="/" className="link-btn">Back to Sign in</Link>
          </div>
        </form>
      </section>
    </main>
  )
}
