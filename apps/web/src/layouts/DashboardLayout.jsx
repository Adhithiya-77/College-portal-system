import { Suspense, useEffect, useState } from 'react'
import LoadingSpinner from '../components/LoadingSpinner'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import Sidebar from '../components/Sidebar'
import Topbar from '../components/Topbar'
import { useAuth } from '../features/auth/AuthContext'

const isMobile = () => window.matchMedia('(max-width: 1024px)').matches

export default function DashboardLayout({ role, items }) {
  const { logout } = useAuth()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [drawer, setDrawer] = useState(false) // tablet and mobile
  const [collapsed, setCollapsed] = useState(false) // desktop

  useEffect(() => { setDrawer(false); window.scrollTo(0, 0) }, [pathname])

  const handleLogout = async () => {
    await logout()
    navigate('/', { replace: true })
  }

  return (
    <div className={`layout ${collapsed ? 'collapsed' : ''} ${drawer ? 'drawer-open' : ''}`}>
      <Sidebar role={role} items={items.filter((i) => !i.hidden)} onNavigate={() => setDrawer(false)}
        onLogout={handleLogout} />
      <div className="backdrop" onClick={() => setDrawer(false)} />
      <div className="main">
        <Topbar onMenu={() => (isMobile() ? setDrawer(true) : setCollapsed((c) => !c))} />
        <main className="content" key={pathname}>
          <Suspense fallback={<LoadingSpinner />}><Outlet /></Suspense>
        </main>
      </div>
    </div>
  )
}
