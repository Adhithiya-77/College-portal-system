import axios from 'axios'

// Shared Axios instance for the backend API.
export const api = axios.create({
  baseURL: import.meta.env.DEV ? '/api' : import.meta.env.VITE_API_URL || '/api',
  timeout: 10000,
  withCredentials: true,
})

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('cc_token') || sessionStorage.getItem('cc_token')
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status
    const url = error.config?.url || ''
    if (status === 401 && !url.includes('/auth/login') && !url.includes('/auth/me') && !url.includes('/auth/logout')) {
      window.dispatchEvent(new CustomEvent('cc:unauthorized'))
    }
    const message = error.response?.data?.message || error.message || 'Request failed.'
    const wrapped = new Error(message)
    wrapped.response = error.response
    wrapped.status = status
    wrapped.isNetworkError = !error.response
    return Promise.reject(wrapped)
  },
)
