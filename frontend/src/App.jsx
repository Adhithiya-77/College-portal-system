import { Navigate, Route, Routes } from 'react-router-dom'
import LoginPage from './pages/auth/LoginPage'
import NotAllowedPage from './pages/NotAllowedPage'
import DashboardLayout from './layouts/DashboardLayout'
import student from './pages/student/routes'
import teacher from './pages/teacher/routes'
import hod from './pages/hod/routes'
import admin from './pages/admin/routes'
import { useAuth } from './context/AuthContext'

const portals = { student, teacher, hod, admin }

// Frontend demonstration only; real authorisation belongs in the backend.
function Protected({ role, children }) {
  const { user } = useAuth()
  if (!user) return <Navigate to="/" replace />
  if (user.role !== role) return <NotAllowedPage />
  return children
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<LoginPage />} />
      {Object.entries(portals).map(([role, items]) => (
        <Route key={role} path={`/${role}`} element={<Protected role={role}><DashboardLayout role={role} items={items} /></Protected>}>
          <Route index element={<Navigate to="dashboard" replace />} />
          {items.map((i) => <Route key={i.path} path={i.path} element={i.element} />)}
          <Route path="*" element={<NotAllowedPage title="Page not found" message="This page is not part of your portal." />} />
        </Route>
      ))}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
