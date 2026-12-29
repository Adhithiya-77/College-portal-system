import { useState } from 'react'
import { Pencil } from 'lucide-react'
import PageHeader from '../../components/PageHeader'
import ProfileCard from '../../components/ProfileCard'
import PasswordChangePanel from '../../features/auth/PasswordChangePanel'
import Modal from '../../components/Modal'
import RecordForm from '../../components/RecordForm'
import { useAuth } from '../../features/auth/AuthContext'
import { useData } from '../../context/DataContext'

export default function Settings() {
  const { user, refreshUser } = useAuth()
  const { run } = useData()
  const [editing, setEditing] = useState(false)

  return (
    <>
      <PageHeader title="Settings" subtitle="Your account and portal preferences">
        <button className="btn btn-gold" onClick={() => setEditing(true)}><Pencil size={16} />Edit profile</button>
      </PageHeader>
      <ProfileCard user={user} />
      <div style={{ marginTop: 16, maxWidth: 760 }}>
        <PasswordChangePanel />
      </div>
      {editing && (
        <Modal title="Edit profile" onClose={() => setEditing(false)}>
          <RecordForm
            initial={user}
            onCancel={() => setEditing(false)}
            fields={[
              { name: 'name', label: 'Name' },
              { name: 'designation', label: 'Designation' },
              { name: 'email', label: 'Email', type: 'email' },
              { name: 'phone', label: 'Phone', type: 'tel' },
            ]}
            onSubmit={async (v) => {
              if (await run((s) => s.saveRecord('admins', { ...v, id: user.id }, user), 'Profile updated')) {
                await refreshUser()
                setEditing(false)
              }
            }}
          />
        </Modal>
      )}
    </>
  )
}
