import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import * as service from '../services/dataService'
import { EMPTY_DB } from '../services/dataService'
import { useAuth } from '../features/auth/AuthContext'

const DataContext = createContext(null)

export function DataProvider({ children }) {
  const { status, user } = useAuth()
  const [db, setDb] = useState(EMPTY_DB)
  const [loading, setLoading] = useState(false)
  const [toast, setToast] = useState(null)
  const [error, setError] = useState('')
  const requestVersion = useRef(0)

  const loadData = useCallback(async () => {
    const version = ++requestVersion.current
    setLoading(true)
    setError('')
    try {
      const snapshot = await service.fetchAll()
      if (version === requestVersion.current) setDb(snapshot)
    } catch (e) {
      if (version === requestVersion.current) setError(e.message || 'Could not load portal data.')
    } finally {
      if (version === requestVersion.current) setLoading(false)
    }
  }, [])

  useEffect(() => {
    requestVersion.current += 1
    if (status === 'authenticated' && user && !user.mustChangePassword) {
      loadData()
    } else if (status === 'unauthenticated' || status === 'error' || user?.mustChangePassword) {
      setDb(EMPTY_DB)
      setError('')
      setLoading(false)
    }
    return () => { requestVersion.current += 1 }
  }, [status, user?.id, user?.mustChangePassword, loadData])

  useEffect(() => {
    if (!toast) return undefined
    const timer = setTimeout(() => setToast(null), 3500)
    return () => clearTimeout(timer)
  }, [toast])

  // Runs a service call, refreshes state and reports the outcome.
  const run = useCallback(async (call, message, onError) => {
    const version = requestVersion.current
    try {
      const next = await call(service)
      if (version !== requestVersion.current) return false
      if (next) setDb(next)
      if (message) setToast({ text: message })
      return true
    } catch (e) {
      if (version !== requestVersion.current) return false
      if (!onError?.(e)) setToast({ text: e.message, error: true })
      return false
    }
  }, [])

  return (
    <DataContext.Provider value={{ db, loading, error, reload: loadData, run }}>
      {children}
      {toast && <div className={`toast ${toast.error ? 'toast-error' : ''}`} role="status">{toast.text}</div>}
    </DataContext.Provider>
  )
}

export const useData = () => useContext(DataContext)
