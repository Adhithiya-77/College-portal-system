import { Navigate, Route, Routes } from 'react-router-dom'
import LoginPage from './features/auth/LoginPage'
import ActivateAccountPage from './features/auth/ActivateAccountPage'
import ForcePasswordChangePage from './features/auth/ForcePasswordChangePage'
import NotAllowedPage from './pages/NotAllowedPage'
import ProtectedRoute from './features/auth/ProtectedRoute'
import DashboardLayout from './layouts/DashboardLayout'
import student from './pages/student/routes'
import teacher from './pages/teacher/routes'
import hod from './pages/hod/routes'
import admin from './pages/admin/routes'

const portals = { student, teacher, hod, admin }

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<LoginPage />} />
      <Route path="/activate-account" element={<ActivateAccountPage key="activate" mode="activate" />} />
      <Route path="/reset-password" element={<ActivateAccountPage key="reset" mode="reset" />} />
      <Route
        path="/change-password"
        element={
          <ProtectedRoute allowForcedPasswordChange>
            <ForcePasswordChangePage />
          </ProtectedRoute>
        }
      />
      {Object.entries(portals).map(([role, items]) => (
        <Route
          key={role}
          path={`/${role}`}
          element={
            <ProtectedRoute role={role}>
              <DashboardLayout role={role} items={items} />
            </ProtectedRoute>
          }
        >
          <Route index element={<Navigate to="dashboard" replace />} />
          {items.map((i) => <Route key={i.path} path={i.path} element={i.element} />)}
          <Route path="*" element={<NotAllowedPage title="Page not found" message="This page is not part of your portal." />} />
        </Route>
      ))}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
