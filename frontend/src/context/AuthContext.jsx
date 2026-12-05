import { createContext, useContext, useEffect, useState } from 'react'
import * as authService from '../services/authService'
import { allUsers } from '../services/access'
import { useData } from './DataContext'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const { db, run } = useData()
  const [session, setSession] = useState(authService.getSession)

  // Derived from data, so edits and deactivation apply immediately.
  const user = session ? allUsers(db).find((u) => u.id === session.id && u.role === session.role && u.active) || null : null

  useEffect(() => {
    if (session && !user) {
      authService.logout()
      setSession(null)
    }
  }, [session, user])

  const login = async (loginId, password, remember) => {
    const found = await authService.login(loginId, password, remember)
    await run((s) => s.fetchAll())
    setSession({ id: found.id, role: found.role })
    return found
  }

  const logout = () => {
    authService.logout()
    setSession(null)
  }

  return <AuthContext.Provider value={{ user, login, logout }}>{children}</AuthContext.Provider>
}

export const useAuth = () => useContext(AuthContext)
