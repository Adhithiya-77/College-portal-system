const net = require('net')
const fs = require('fs')
const path = require('path')
const concurrently = require('concurrently')

function preferredPort() {
  if (process.env.PORT) return Number(process.env.PORT)
  const envPath = path.resolve(__dirname, '../apps/api/.env')
  if (!fs.existsSync(envPath)) return 5000
  const portLine = fs.readFileSync(envPath, 'utf8').split(/\r?\n/).find((line) => /^\s*PORT\s*=/.test(line))
  const configuredPort = portLine?.split('=').slice(1).join('=').trim().replace(/^['"]|['"]$/g, '')
  return configuredPort ? Number(configuredPort) : 5000
}

function isPortAvailable(port) {
  return new Promise((resolve, reject) => {
    const server = net.createServer()
    server.once('error', (error) => {
      if (error.code === 'EADDRINUSE' || error.code === 'EACCES') return resolve(false)
      reject(error)
    })
    server.listen(port, '127.0.0.1', () => server.close(() => resolve(true)))
  })
}

async function selectPort(start, end) {
  for (let port = start; port <= end; port += 1) {
    if (await isPortAvailable(port)) return port
  }
  throw new Error(`No available development port in range ${start}-${end}.`)
}

async function startDevelopment() {
  const preferredBackendPort = preferredPort()
  if (!Number.isInteger(preferredBackendPort) || preferredBackendPort < 1 || preferredBackendPort > 65535) {
    throw new Error('PORT must be a valid TCP port number.')
  }
  const backendPort = await selectPort(preferredBackendPort, preferredBackendPort + 99)
  const frontendPort = await selectPort(5173, 5199)
  const backendEnv = { ...process.env, PORT: String(backendPort) }
  const frontendEnv = {
    ...process.env,
    VITE_BACKEND_URL: `http://127.0.0.1:${backendPort}`,
  }

  console.log(`CampusConnect backend: http://127.0.0.1:${backendPort}`)
  console.log(`CampusConnect frontend: http://127.0.0.1:${frontendPort}`)
  if (backendPort !== 5000) console.log('Port 5000 is occupied; selected the next available backend port.')
  if (frontendPort !== 5173) console.log('Port 5173 is occupied; selected the next available frontend port.')

  const npmCommand = process.platform === 'win32' ? 'npm.cmd' : 'npm'
  const run = concurrently(
    [
      { command: `${npmCommand} run dev --workspace=campusconnect-backend`, name: 'backend', env: backendEnv },
      {
        command: `${npmCommand} run dev --workspace=campusconnect-frontend -- --host 127.0.0.1 --port ${frontendPort} --strictPort`,
        name: 'frontend',
        env: frontendEnv,
      },
    ],
    {
      prefix: '[{name}]',
      prefixColors: ['cyan', 'green'],
      killOthersOn: ['failure'],
      handleInput: true,
      successCondition: 'all',
    },
  )

  await run.result
}

startDevelopment().catch((error) => {
  console.error('Unable to start CampusConnect development servers:', error.message)
  process.exitCode = 1
})
