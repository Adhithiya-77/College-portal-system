import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import * as authService from '../services/authService'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [status, setStatus] = useState('loading') // 'loading' | 'authenticated' | 'unauthenticated' | 'error'
  const [authReason, setAuthReason] = useState('') // '' | 'expired' | 'unavailable'

  const verify = useCallback(async ({ showLoading = true } = {}) => {
    const hadToken = authService.hasStoredToken()
    if (showLoading) setStatus('loading')
    try {
      const verifiedUser = await authService.verifySession()
      setUser(verifiedUser)
      setStatus('authenticated')
      setAuthReason('')
      return verifiedUser
    } catch (err) {
      setUser(null)
      if (err.status === 401 || err.status === 403) {
        authService.clearAuthStorage()
        setStatus('unauthenticated')
        setAuthReason(hadToken ? 'expired' : '')
        return null
      }
      // Network or 5xx error: never grant access when backend cannot verify session.
      setStatus('error')
      setAuthReason('unavailable')
      return null
    }
  }, [])

  useEffect(() => {
    verify({ showLoading: true })

    const onUnauthorized = () => {
      authService.clearAuthStorage()
      setUser(null)
      setStatus('unauthenticated')
      setAuthReason('expired')
    }

    const onStorage = (e) => {
      if (e.key === 'cc_token' || e.key === null) {
        verify({ showLoading: true })
      }
    }

    const onPageShow = (e) => {
      if (e.persisted) {
        verify({ showLoading: true })
      }
    }

    window.addEventListener('cc:unauthorized', onUnauthorized)
    window.addEventListener('storage', onStorage)
    window.addEventListener('pageshow', onPageShow)
    return () => {
      window.removeEventListener('cc:unauthorized', onUnauthorized)
      window.removeEventListener('storage', onStorage)
      window.removeEventListener('pageshow', onPageShow)
    }
  }, [verify])

  const login = async (loginId, password, remember) => {
    const verifiedUser = await authService.login(loginId, password, remember)
    setUser(verifiedUser)
    setStatus('authenticated')
    setAuthReason('')
    return verifiedUser
  }

  const logout = async () => {
    await authService.logout()
    setUser(null)
    setStatus('unauthenticated')
    setAuthReason('')
  }

  const refreshUser = useCallback(() => verify({ showLoading: false }), [verify])

  return (
    <AuthContext.Provider
      value={{
        user,
        status,
        isAuthenticated: status === 'authenticated' && Boolean(user),
        authReason,
        login,
        logout,
        refreshUser,
        retryAuth: () => verify({ showLoading: true }),
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => useContext(AuthContext)
