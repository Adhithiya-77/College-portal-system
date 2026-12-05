function pad(n) {
  return String(n).padStart(2, '0')
}

function formatLocalDate(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

function today() {
  return formatLocalDate(new Date())
}

function dayOffset(offset) {
  const d = new Date()
  d.setDate(d.getDate() + offset)
  return formatLocalDate(d)
}

function nowIso() {
  return new Date().toISOString()
}

module.exports = { today, dayOffset, nowIso, formatLocalDate }
