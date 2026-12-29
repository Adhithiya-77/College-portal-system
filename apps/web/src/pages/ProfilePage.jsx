import PageHeader from '../components/PageHeader'
import ProfileCard from '../components/ProfileCard'
import PasswordChangePanel from '../features/auth/PasswordChangePanel'
import { useAuth } from '../features/auth/AuthContext'

export default function ProfilePage() {
  const { user } = useAuth()
  return (
    <>
      <PageHeader title="My Profile" subtitle="Contact the office to correct any details" />
      <ProfileCard user={user} />
      <div style={{ marginTop: 16, maxWidth: 760 }}>
        <PasswordChangePanel />
      </div>
    </>
  )
}
