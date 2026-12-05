const bcrypt = require('bcrypt')
const env = require('../config/env')
const { AppError } = require('../utils/errors')
const { nowIso } = require('../utils/dates')

function assertUniqueLoginId(db, loginId, excludeUserId = null) {
  const existing = excludeUserId
    ? db.prepare('SELECT id FROM users WHERE login_id = ? AND id != ?').get(loginId, excludeUserId)
    : db.prepare('SELECT id FROM users WHERE login_id = ?').get(loginId)

  if (existing) {
    throw new AppError(409, `The ID "${loginId}" is already in use.`)
  }
}

function assertDepartmentExists(db, departmentId) {
  if (!departmentId) return null
  const dept = db.prepare('SELECT id, code, name, hod_id FROM departments WHERE id = ?').get(departmentId)
  if (!dept) {
    throw new AppError(400, 'Selected department does not exist.')
  }
  return dept
}

function assignHodToDepartment(db, hodId, newDepartmentId) {
  const now = nowIso()
  // Release any department previously headed by this HOD
  db.prepare('UPDATE departments SET hod_id = NULL, updated_at = ? WHERE hod_id = ?').run(now, hodId)

  if (newDepartmentId) {
    assertDepartmentExists(db, newDepartmentId)
    // Release any previous HOD of the target department
    db.prepare("UPDATE users SET department_id = NULL, updated_at = ? WHERE role = 'hod' AND department_id = ? AND id != ?").run(
      now,
      newDepartmentId,
      hodId,
    )
    db.prepare('UPDATE departments SET hod_id = ?, updated_at = ? WHERE id = ?').run(hodId, now, newDepartmentId)
  }

  db.prepare('UPDATE users SET department_id = ?, updated_at = ? WHERE id = ?').run(newDepartmentId || null, now, hodId)
}

async function hashInitialPassword(rawPassword) {
  return bcrypt.hash(rawPassword || env.defaultUserPassword, env.bcryptRounds)
}

module.exports = {
  assertUniqueLoginId,
  assertDepartmentExists,
  assignHodToDepartment,
  hashInitialPassword,
}
