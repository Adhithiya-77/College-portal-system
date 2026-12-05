import { useState } from 'react'
import { KeyRound } from 'lucide-react'
import PageHeader from '../components/PageHeader'
import ProfileCard from '../components/ProfileCard'
import Modal from '../components/Modal'
import RecordForm from '../components/RecordForm'
import { useAuth } from '../context/AuthContext'
import { useData } from '../context/DataContext'
import * as authService from '../services/authService'

export default function ProfilePage() {
  const { user } = useAuth()
  const { run } = useData()
  const [changing, setChanging] = useState(false)

  const fields = [
    { name: 'currentPassword', label: 'Current password', type: 'password', wide: true },
    { name: 'newPassword', label: 'New password', type: 'password', validate: (v) => v.length < 6 && 'Minimum 6 characters.' },
    { name: 'confirmPassword', label: 'Confirm password', type: 'password', validate: (v, all) => v !== all.newPassword && 'Passwords do not match.' },
  ]

  return (
    <>
      <PageHeader title="My Profile" subtitle="Contact the office to correct any details">
        <button className="btn btn-gold" onClick={() => setChanging(true)}><KeyRound size={16} />Change password</button>
      </PageHeader>
      <ProfileCard user={user} />
      {changing && (
        <Modal title="Change password" onClose={() => setChanging(false)}>
          <RecordForm
            fields={fields}
            initial={{}}
            submitLabel="Update password"
            onCancel={() => setChanging(false)}
            onSubmit={async (v) => {
              const ok = await run(async (s) => {
                await authService.changePassword(v.currentPassword, v.newPassword)
                return s.fetchAll()
              }, 'Password updated')
              if (ok) setChanging(false)
            }}
          />
        </Modal>
      )}
    </>
  )
}
