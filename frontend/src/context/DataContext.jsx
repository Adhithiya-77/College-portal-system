import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import * as service from '../services/dataService'
import LoadingSpinner from '../components/LoadingSpinner'

const DataContext = createContext(null)

export function DataProvider({ children }) {
  const [db, setDb] = useState(null)
  const [toast, setToast] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    service.fetchAll().then(setDb).catch((e) => setError(e.message))
    // Keep multiple tabs in step.
    const sync = () => service.fetchAll().then(setDb)
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [])

  useEffect(() => {
    if (!toast) return undefined
    const timer = setTimeout(() => setToast(null), 3500)
    return () => clearTimeout(timer)
  }, [toast])

  // Runs a service call, refreshes state and reports the outcome.
  const run = useCallback(async (call, message) => {
    try {
      const next = await call(service)
      if (next) setDb(next)
      if (message) setToast({ text: message })
      return true
    } catch (e) {
      setToast({ text: e.message, error: true })
      return false
    }
  }, [])

  if (error) return <p className="boot-error">Could not load data: {error}</p>
  if (!db) return <LoadingSpinner />

  return (
    <DataContext.Provider value={{ db, run }}>
      {children}
      {toast && <div className={`toast ${toast.error ? 'toast-error' : ''}`} role="status">{toast.text}</div>}
    </DataContext.Provider>
  )
}

export const useData = () => useContext(DataContext)
