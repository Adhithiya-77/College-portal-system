import { api } from '../../services/api'

const TOKEN_KEY = 'cc_token'
const LEGACY_SESSION_KEY = 'cc_session'
const LOGIN_ID_KEY = 'cc_login_id'

export function clearAuthStorage({ clearRememberedId = false } = {}) {
  for (const store of [localStorage, sessionStorage]) {
    store.removeItem(TOKEN_KEY)
    store.removeItem(LEGACY_SESSION_KEY)
    if (clearRememberedId) {
      store.removeItem(LOGIN_ID_KEY)
      store.removeItem('cc_remember_login_id')
    }
  }
}

export function hasStoredToken() {
  try {
    return Boolean(localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY))
  } catch {
    return false
  }
}

function updateStoredToken(token) {
  if (!token) return
  if (localStorage.getItem(TOKEN_KEY)) {
    localStorage.setItem(TOKEN_KEY, token)
  } else if (sessionStorage.getItem(TOKEN_KEY)) {
    sessionStorage.setItem(TOKEN_KEY, token)
  } else {
    sessionStorage.setItem(TOKEN_KEY, token)
  }
}

export async function login(loginId, password, remember = false) {
  const { data } = await api.post('/auth/login', { loginId, password, remember: Boolean(remember) })
  clearAuthStorage()
  const store = remember ? localStorage : sessionStorage
  store.setItem(TOKEN_KEY, data.token)
  return data.user
}

export async function verifySession() {
  localStorage.removeItem(LEGACY_SESSION_KEY)
  sessionStorage.removeItem(LEGACY_SESSION_KEY)
  const { data } = await api.get('/auth/me')
  if (!data?.user || !data.user.active || data.user.accountStatus === 'pending') {
    throw Object.assign(new Error('Invalid or inactive user session.'), { status: 401 })
  }
  return data.user
}

export async function logout() {
  const token = localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY)
  try {
    await api.post(
      '/auth/logout',
      {},
      token ? { headers: { Authorization: `Bearer ${token}` } } : undefined,
    )
  } catch {
    // Always clear local auth state even if the server is unreachable.
  } finally {
    clearAuthStorage({ clearRememberedId: true })
  }
}

export async function changePassword(currentPassword, newPassword, confirmPassword) {
  const { data } = await api.post('/auth/change-password', {
    currentPassword,
    newPassword,
    confirmPassword,
  })
  if (data?.token) {
    updateStoredToken(data.token)
  }
  return data
}

export async function activateAccount({ token, password, confirmPassword }) {
  const { data } = await api.post('/auth/activate-account', { token, password, confirmPassword })
  return data
}

export async function resetPassword({ token, password, confirmPassword }) {
  const { data } = await api.post('/auth/reset-password', { token, password, confirmPassword })
  return data
}
