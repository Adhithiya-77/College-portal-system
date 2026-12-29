import { useState } from 'react'
import Panel from '../../components/Panel'
import RecordForm from '../../components/RecordForm'
import { useAuth } from './AuthContext'
import * as authService from './authService'
import { PASSWORD_HINT, validatePasswordStrength } from './passwordPolicy'

export default function PasswordChangePanel() {
  const { refreshUser } = useAuth()
  const [formKey, setFormKey] = useState(0)
  const [feedback, setFeedback] = useState(null)

  const fields = [
    { name: 'currentPassword', label: 'Current Password', type: 'password', wide: true },
    {
      name: 'newPassword',
      label: 'New Password',
      type: 'password',
      hint: PASSWORD_HINT,
      validate: (v) => validatePasswordStrength(v),
    },
    {
      name: 'confirmPassword',
      label: 'Confirm New Password',
      type: 'password',
      validate: (v, all) => v !== all.newPassword && 'Passwords do not match.',
    },
  ]

  return (
    <Panel title="Password Management">
      <p className="muted">Update your account password. Your current password is required.</p>
      {feedback && (
        <div className={feedback.error ? 'alert' : 'badge badge-green'} role="status" style={{ marginBottom: 12, padding: '10px 12px', display: 'block' }}>
          {feedback.text}
        </div>
      )}
      <RecordForm
        key={formKey}
        fields={fields}
        initial={{}}
        submitLabel="Update password"
        onCancel={() => {
          setFormKey((k) => k + 1)
          setFeedback(null)
        }}
        onSubmit={async (v) => {
          setFeedback(null)
          try {
            const res = await authService.changePassword(v.currentPassword, v.newPassword, v.confirmPassword)
            await refreshUser()
            setFormKey((k) => k + 1)
            setFeedback({ text: res?.message || 'Password updated successfully.', error: false })
          } catch (err) {
            setFeedback({ text: err.response?.data?.message || err.message, error: true })
          }
        }}
      />
    </Panel>
  )
}
