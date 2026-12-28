const bcrypt = require('bcrypt')
const { z } = require('zod')
const env = require('../config/env')
const { AppError } = require('../utils/errors')
const { nowIso } = require('../utils/dates')

const SELECT_STUDENT = `
  SELECT u.*, s.register_no, s.year, s.section, s.class_id, r.status AS academic_status, r.semester
  FROM users u JOIN students s ON s.user_id = u.id
  LEFT JOIN student_academic_records r ON r.student_id = s.user_id AND r.status IN ('active','graduated')
  WHERE u.role = 'student'
`

function accountIdSchema(label) {
  const required = `${label} is required.`
  return z.string({ error: issue => issue.input === undefined ? required : `${label} must be text.` })
    .trim().min(1, required).max(20, `${label} cannot exceed 20 characters.`)
    .regex(/^(?=.*[A-Za-z0-9])[A-Za-z0-9-]+$/, 'Use letters, numbers and hyphens, with at least one letter or number.')
}

// Run under the creation transaction's write lock, after any asynchronous hashing.
function assertUniqueLoginId(db, loginId, field) {
  if (db.prepare('SELECT 1 FROM users WHERE login_id = ?').get(loginId)) {
    const message = 'This login ID is already in use. Enter a different ID.'
    throw new AppError(409, message, [{ path: [field], message }])
  }
}

function assertUnchangedId(provided, existing, field) {
  if (provided !== undefined && provided !== existing) {
    const message = 'Account IDs cannot be changed after creation.'
    throw new AppError(400, message, [{ path: [field], message }])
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

async function hashInitialPassword(loginId) {
  return bcrypt.hash(loginId, env.bcryptRounds)
}

module.exports = {
  SELECT_STUDENT,
  accountIdSchema,
  assertUnchangedId,
  assertUniqueLoginId,
  assertDepartmentExists,
  assignHodToDepartment,
  hashInitialPassword,
}
