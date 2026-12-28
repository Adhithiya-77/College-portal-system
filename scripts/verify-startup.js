// HTTP/process smoke checks only; never connects a browser or the live database.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const net = require('node:net')
const crypto = require('node:crypto')
const { spawn, execFile } = require('node:child_process')

const root = path.resolve(__dirname, '..')
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-startup-'))
const delay = ms => new Promise(resolve => setTimeout(resolve, ms))
const children = new Set()
const baseEnv = {
  ...process.env, DB_PATH: path.join(temp, 'production.db'),
  JWT_SECRET: crypto.randomBytes(48).toString('base64url'),
  ADMIN_ID: 'SMOKE-ADMIN', ADMIN_PASSWORD: crypto.randomBytes(24).toString('base64url') + 'Aa1!',
  BCRYPT_ROUNDS: '10', COOKIE_SECURE: 'true', TRUST_PROXY: '',
  JWT_EXPIRES_IN: '30m',
  CORS_ORIGIN: 'https://portal.example.invalid', SERVE_FRONTEND: 'true',
}

async function freePort() {
  const server = net.createServer()
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve) })
  const { port } = server.address()
  await new Promise(resolve => server.close(resolve))
  return port
}
function launch(command, args, env, ipc = false) {
  const child = spawn(command, args, {
    cwd: root, env, windowsHide: true, detached: process.platform !== 'win32',
    stdio: ['ignore', 'pipe', 'pipe', ...(ipc ? ['ipc'] : [])],
  })
  child.output = ''
  child.stdout.on('data', data => { child.output += data })
  child.stderr.on('data', data => { child.output += data })
  child.on('error', error => { child.launchError = error })
  children.add(child)
  console.log(`Started isolated verification process ${child.pid}`)
  return child
}
function npm(script, env) {
  return process.platform === 'win32'
    ? launch(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', `npm.cmd run ${script}`], env)
    : launch('npm', ['run', script], env)
}
async function waitFor(child, check) {
  const deadline = Date.now() + 45000
  while (Date.now() < deadline) {
    if (child.launchError) throw child.launchError
    if (child.exitCode !== null) throw new Error('Startup process exited: ' + child.output)
    try { if (await check()) return } catch { /* Retry while the process starts. */ }
    await delay(200)
  }
  throw new Error('Startup check timed out: ' + child.output)
}
async function stop(child) {
  if (child.exitCode !== null) { children.delete(child); return }
  if (process.platform === 'win32') {
    await new Promise((resolve, reject) => execFile('taskkill.exe', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true }, error => error && child.exitCode === null ? reject(error) : resolve()))
  } else {
    process.kill(-child.pid, 'SIGTERM')
  }
  await Promise.race([new Promise(resolve => child.once('close', resolve)), delay(5000)])
  children.delete(child)
}
async function health(base) {
  const response = await fetch(base + '/api/health', { signal: AbortSignal.timeout(2000) })
  return response.status === 200 && (await response.json()).status === 'ok'
}
async function signIn(base) {
  const response = await fetch(base + '/api/auth/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ loginId: baseEnv.ADMIN_ID, password: baseEnv.ADMIN_PASSWORD, remember: true }),
  })
  assert.equal(response.status, 200)
  assert.match(response.headers.get('set-cookie'), /HttpOnly/)
  const data = await response.json()
  assert.equal(data.user.role, 'admin')
  return { token: data.token, cookie: response.headers.get('set-cookie') }
}

async function main() {
  assert.ok(fs.existsSync(path.join(root, 'frontend/dist/index.html')), 'Run npm run build first.')
  const port = await freePort()
  const env = { ...baseEnv, NODE_ENV: 'production', PORT: String(port) }
  const base = `http://127.0.0.1:${port}`
  let child = npm('start', env)
  await waitFor(child, () => health(base))
  const html = await fetch(base + '/admin/dashboard')
  assert.equal(html.status, 200)
  assert.match(html.headers.get('content-type'), /text\/html/)
  const content = await html.text()
  assert.match(content, /CampusConnect/)
  const asset = content.match(/src="([^"]+\.js)"/)[1]
  const javascript = await fetch(base + asset)
  assert.equal(javascript.status, 200)
  assert.match(javascript.headers.get('cache-control'), /immutable/)
  assert.ok(!(await javascript.text()).includes('http://localhost:5000/api'), 'Production build still contains the old localhost API override.')
  assert.equal((await fetch(base + '/images/logo.svg')).status, 200)
  const auth = await signIn(base)
  assert.match(auth.cookie, /Secure/)
  assert.ok(Number(auth.cookie.match(/Max-Age=(\d+)/)[1]) <= 1800)
  assert.match(html.headers.get('content-security-policy'), /script-src 'self'/)
  assert.equal((await fetch(base + '/api/leave/overview', { headers: { Authorization: 'Bearer ' + auth.token } })).status, 200)
  assert.equal((await fetch(base + '/api/missing', { headers: { Authorization: 'Bearer ' + auth.token } })).status, 404)
  assert.equal((await fetch(base + '/assets/missing.js')).status, 404)
  assert.equal((await fetch(base + '/.env')).status, 404)
  for (let attempt = 1; attempt <= 11; attempt++) {
    const response = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ loginId: 'UNKNOWN-SMOKE', password: 'invalid' }) })
    assert.equal(response.status, attempt <= 10 ? 401 : 429)
  }
  await stop(child)
  // Restart with the same isolated SQLite file and confirm session/credential persistence.
  child = npm('start', env)
  await waitFor(child, () => health(base))
  assert.equal((await fetch(base + '/api/auth/me', { headers: { Authorization: 'Bearer ' + auth.token } })).status, 200)
  await signIn(base)
  await stop(child)
  console.log('PASS production: root npm start, SPA routing, assets, security headers, API, login and persistent restart')

  const devPort = await freePort()
  const dev = npm('dev', { ...baseEnv, NODE_ENV: 'development', PORT: String(devPort), DB_PATH: path.join(temp, 'development.db'),
    COOKIE_SECURE: 'false', SERVE_FRONTEND: 'false', CORS_ORIGIN: 'http://localhost:5173' })
  let frontend
  await waitFor(dev, async () => {
    frontend = dev.output.match(/CampusConnect frontend: (http:\/\/127\.0\.0\.1:\d+)/)?.[1]
    return frontend && await health(frontend) && await health(`http://127.0.0.1:${devPort}`)
  })
  assert.equal((await fetch(frontend)).status, 200)
  const signedIn = await signIn(frontend)
  assert.equal((await fetch(frontend + '/api/bootstrap', { headers: { Authorization: 'Bearer ' + signedIn.token } })).status, 200)
  await stop(dev)
  console.log('PASS development: root npm run dev, frontend, direct/proxied health, login and bootstrap')

  // Windows terminates processes on OS SIGTERM. Emit the signal internally to
  // exercise the portable shutdown handler without claiming Linux signal testing.
  const gracefulPort = await freePort()
  const graceful = launch(process.execPath, ['-e', "process.on('message', () => { process.emit('SIGTERM'); process.disconnect() }); require('./scripts/start.js')"],
    { ...env, PORT: String(gracefulPort) }, true)
  await waitFor(graceful, () => health(`http://127.0.0.1:${gracefulPort}`))
  const exited = new Promise(resolve => graceful.once('close', resolve))
  graceful.send('shutdown')
  assert.equal(await Promise.race([exited, delay(12000).then(() => 'timeout')]), 0)
  children.delete(graceful)
  assert.match(graceful.output, /closing HTTP server and database/)
  console.log('PASS graceful shutdown handler: simulated SIGTERM, HTTP close, SQLite close and clean exit')
}

main().catch(error => {
  console.error(error.message)
  process.exitCode = 1
}).finally(async () => {
  for (const child of children) await stop(child)
  fs.rmSync(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
})
