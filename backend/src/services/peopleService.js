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
  // This helper may also be called from HOD management outside an existing
  // transaction, so it owns the transaction that updates both sides.
  const update = db.transaction(() => {
    const target = newDepartmentId ? assertDepartmentExists(db, newDepartmentId) : null
    if (newDepartmentId && !target) throw new AppError(404, 'Department not found.')
    const user = db.prepare('SELECT id, role, department_id, active, account_status FROM users WHERE id = ?').get(hodId)
    if (!user) throw new AppError(404, 'Selected HOD account was not found.')
    if (user.role !== 'hod') throw new AppError(400, 'Selected account does not have the HOD role.')
    const hod = user
    if (newDepartmentId && (!hod.active || hod.account_status === 'inactive')) {
      throw new AppError(400, 'Inactive HOD accounts cannot be assigned.')
    }

    if (newDepartmentId) {
      const linkedDepartment = db.prepare('SELECT id, hod_id FROM departments WHERE hod_id = ?').get(hodId)
      const currentDepartmentId = linkedDepartment?.id || hod.department_id
      if (currentDepartmentId && currentDepartmentId !== newDepartmentId) {
        throw new AppError(409, 'This HOD is already assigned to another department. Remove that assignment first.')
      }
      if (target.hod_id && target.hod_id !== hodId) {
        throw new AppError(409, 'This department already has another HOD. Remove that assignment first.')
      }
      db.prepare('UPDATE departments SET hod_id = ?, updated_at = ? WHERE id = ?').run(hodId, now, newDepartmentId)
      db.prepare('UPDATE users SET department_id = ?, updated_at = ? WHERE id = ?').run(newDepartmentId, now, hodId)
      return
    }

    db.prepare('UPDATE departments SET hod_id = NULL, updated_at = ? WHERE hod_id = ?').run(now, hodId)
    db.prepare("UPDATE users SET department_id = NULL, updated_at = ? WHERE id = ? AND role = 'hod'").run(now, hodId)
  })
  update()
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
