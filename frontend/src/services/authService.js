// Authentication layer. To use a real backend, set VITE_USE_MOCK=false.
import { api, USE_MOCK } from './api'
import { readDb } from './mockDb'
import { demoCredentials, DEFAULT_PASSWORD } from '../data/demoCredentials'
import { allUsers } from './access'

const SESSION = 'cc_session'

function clearLocalSession() {
  for (const store of [localStorage, sessionStorage]) {
    store.removeItem(SESSION)
    store.removeItem('cc_token')
  }
}

export async function login(loginId, password, remember) {
  let result
  if (USE_MOCK) {
    const user = allUsers(readDb()).find((u) => u.loginId.toLowerCase() === loginId.trim().toLowerCase())
    const expected = user && (demoCredentials[user.loginId] || DEFAULT_PASSWORD)
    if (!user || password !== expected) throw new Error('Incorrect Login ID or password.')
    if (!user.active) throw new Error('This account is deactivated. Contact the administrator.')
    result = { user, token: `mock-${user.id}` }
  } else {
    result = (await api.post('/auth/login', { loginId, password })).data
  }
  clearLocalSession()
  const store = remember ? localStorage : sessionStorage
  store.setItem(SESSION, JSON.stringify({ id: result.user.id, role: result.user.role }))
  store.setItem('cc_token', result.token)
  return result.user
}

export function getSession() {
  try {
    return JSON.parse(localStorage.getItem(SESSION) || sessionStorage.getItem(SESSION))
  } catch {
    return null
  }
}

export function logout() {
  const token = localStorage.getItem('cc_token') || sessionStorage.getItem('cc_token')
  clearLocalSession()
  if (!USE_MOCK && token) {
    api.post('/auth/logout', {}, { headers: { Authorization: `Bearer ${token}` } }).catch(() => {})
  }
}

export async function changePassword(currentPassword, newPassword) {
  if (USE_MOCK) return { message: 'Password updated successfully.' }
  const res = await api.post('/auth/change-password', { currentPassword, newPassword })
  return res.data
}
