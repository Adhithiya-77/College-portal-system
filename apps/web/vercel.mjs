const apiOrigin = process.env.API_ORIGIN?.trim()
const api = apiOrigin && URL.canParse(apiOrigin) ? new URL(apiOrigin) : null

if (!api || api.protocol !== 'https:' || apiOrigin.replace(/\/$/, '') !== api.origin) {
  throw new Error('Set API_ORIGIN to the HTTPS origin of the CampusConnect API host, without a path or credentials.')
}

export const config = {
  framework: 'vite',
  installCommand: 'npm ci --workspace=campusconnect-frontend --include=dev',
  buildCommand: 'npm run build',
  outputDirectory: 'dist',
  rewrites: [
    { source: '/api/:path*', destination: `${api.origin}/api/:path*` },
    { source: '/(activate-account|reset-password|change-password)', destination: '/index.html' },
    { source: '/(student|teacher|hod|admin)(/.*)?', destination: '/index.html' },
  ],
}
