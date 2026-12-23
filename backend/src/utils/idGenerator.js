const { AppError } = require('./errors')

const ROLE_FORMAT = {
  student: { prefix: 'STD', pad: 4 },
  teacher: { prefix: 'TCH', pad: 3 },
  hod: { prefix: 'HOD', pad: 3 },
}

function formatRoleId(role, num) {
  const cfg = ROLE_FORMAT[role]
  if (!cfg) throw new AppError(400, `Unsupported role for ID generation: ${role}`)
  return `${cfg.prefix}${String(num).padStart(cfg.pad, '0')}`
}

function syncSequenceFloor(db, role) {
  const cfg = ROLE_FORMAT[role]
  if (!cfg) return 0
  // Only consider IDs whose numeric part fits within the standard padding length.
  // Manually-specified IDs like TCH8801 (4 digits, pad=3) are outside the
  // auto-generated range and must not raise the sequence floor.
  const maxAutoNum = Math.pow(10, cfg.pad) - 1
  const regex = new RegExp(`^${cfg.prefix}(\\d+)$`, 'i')
  const rows = db.prepare('SELECT login_id FROM users WHERE role = ?').all(role)
  let maxNum = 0
  for (const r of rows) {
    const m = regex.exec(String(r.login_id || ''))
    if (m) {
      const n = Number(m[1])
      if (Number.isFinite(n) && n <= maxAutoNum && n > maxNum) maxNum = n
    }
  }
  const existing = db.prepare('SELECT last_number FROM id_sequences WHERE role = ?').get(role)
  // Only advance the floor from existing sequence if it is within the auto range.
  const existingNum = existing?.last_number || 0
  const floor = existingNum <= maxAutoNum ? Math.max(existingNum, maxNum) : maxNum
  db.prepare('INSERT INTO id_sequences (role, last_number) VALUES (?, ?) ON CONFLICT(role) DO UPDATE SET last_number = MAX(last_number, excluded.last_number)').run(
    role,
    floor,
  )
  return floor
}

function nextSequentialLoginId(db, role) {
  let current = syncSequenceFloor(db, role)
  let candidate
  do {
    current += 1
    candidate = formatRoleId(role, current)
  } while (db.prepare('SELECT 1 FROM users WHERE login_id = ?').get(candidate))

  // Store the new sequence value, but only if it is within the auto-generated range.
  const cfg = ROLE_FORMAT[role]
  const maxAutoNum = Math.pow(10, cfg.pad) - 1
  if (current <= maxAutoNum) {
    db.prepare('INSERT INTO id_sequences (role, last_number) VALUES (?, ?) ON CONFLICT(role) DO UPDATE SET last_number = excluded.last_number').run(
      role,
      current,
    )
  }
  return candidate
}

module.exports = {
  formatRoleId,
  syncSequenceFloor,
  nextSequentialLoginId,
}
