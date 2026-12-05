import { useEffect, useState } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import Sidebar from '../components/Sidebar'
import Topbar from '../components/Topbar'
import Modal from '../components/Modal'
import RecordForm from '../components/RecordForm'
import { useAuth } from '../context/AuthContext'
import { useData } from '../context/DataContext'
import * as authService from '../services/authService'

const isMobile = () => window.matchMedia('(max-width: 1024px)').matches

export default function DashboardLayout({ role, items }) {
  const { user, logout } = useAuth()
  const { run } = useData()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [drawer, setDrawer] = useState(false) // tablet and mobile
  const [collapsed, setCollapsed] = useState(false) // desktop

  useEffect(() => { setDrawer(false); window.scrollTo(0, 0) }, [pathname])

  const passwordFields = [
    { name: 'currentPassword', label: 'Current password', type: 'password', wide: true },
    { name: 'newPassword', label: 'New password', type: 'password', validate: (v) => v.length < 6 && 'Minimum 6 characters.' },
    { name: 'confirmPassword', label: 'Confirm password', type: 'password', validate: (v, all) => v !== all.newPassword && 'Passwords do not match.' },
  ]

  return (
    <div className={`layout ${collapsed ? 'collapsed' : ''} ${drawer ? 'drawer-open' : ''}`}>
      <Sidebar role={role} items={items.filter((i) => !i.hidden)} onNavigate={() => setDrawer(false)}
        onLogout={() => { logout(); navigate('/', { replace: true }) }} />
      <div className="backdrop" onClick={() => setDrawer(false)} />
      <div className="main">
        <Topbar onMenu={() => (isMobile() ? setDrawer(true) : setCollapsed((c) => !c))} />
        <main className="content" key={pathname}><Outlet /></main>
      </div>
      {user?.mustChangePassword && (
        <Modal title="Password change required" onClose={() => { logout(); navigate('/', { replace: true }) }}>
          <p className="muted">Please change your initial password before continuing.</p>
          <RecordForm
            fields={passwordFields}
            initial={{}}
            submitLabel="Update password"
            onCancel={() => { logout(); navigate('/', { replace: true }) }}
            onSubmit={async (v) => {
              await run(async (s) => {
                await authService.changePassword(v.currentPassword, v.newPassword)
                return s.fetchAll()
              }, 'Password updated')
            }}
          />
        </Modal>
      )}
    </div>
  )
}
