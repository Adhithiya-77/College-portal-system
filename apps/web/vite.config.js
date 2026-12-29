import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  if (env.VERCEL && env.VITE_API_URL) {
    throw new Error('Remove VITE_API_URL on Vercel so the browser uses the same-origin /api rewrite.')
  }
  const backendUrl = env.VITE_BACKEND_URL || 'http://127.0.0.1:5000'

  return {
    plugins: [react()],
    server: {
      proxy: {
        '/api': {
          target: backendUrl,
          changeOrigin: true,
        },
      },
    },
  }
})
