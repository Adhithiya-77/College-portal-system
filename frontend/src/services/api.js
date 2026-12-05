import axios from 'axios'

export const USE_MOCK = import.meta.env.VITE_USE_MOCK !== 'false'

// Shared Axios instance for the backend API.
export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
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
    const message = error.response?.data?.message || error.message || 'Request failed.'
    const wrapped = new Error(message)
    wrapped.response = error.response
    wrapped.status = error.response?.status
    return Promise.reject(wrapped)
  },
)
