const { AppError } = require('../utils/errors')
const { nowIso, today } = require('../utils/dates')
const { uid } = require('../utils/ids')

// Pending work follows the current roster. Freeze the review scope at closure
// so transfers cannot hide a decision from the class or department that made it.
// Resolve legacy enrollments without a class ID only when exactly one class matches.
const currentClass = `SELECT c.id FROM classes c
  WHERE c.status = 'active' AND c.department_id = a.department_id
    AND (c.id = s.class_id OR (s.class_id IS NULL AND s.year = c.year AND s.section = c.section))
  GROUP BY c.department_id HAVING COUNT(*) = 1`

const routedLeave = `WITH routed AS (
  SELECT f.*,
    CASE WHEN f.status = 'pending' THEN a.department_id ELSE f.closed_department_id END AS route_department,
    CASE WHEN f.status = 'pending' AND f.applicant_role = 'student'
      THEN (${currentClass}) ELSE f.closed_class_id END AS route_class
  FROM leave_requests f JOIN users a ON a.id = f.applicant_id
  LEFT JOIN students s ON s.user_id = a.id
)`

// The same assignments govern the queue, decisions and notification recipients.
const reviewers = `
  SELECT l.id AS requestId, r.id AS reviewerId
  FROM routed l
  LEFT JOIN classes c ON c.id = l.route_class AND c.department_id = l.route_department AND c.status = 'active'
  LEFT JOIN departments d ON d.id = l.route_department
  JOIN users r ON (
    (l.applicant_role = 'student' AND r.role = 'teacher' AND r.department_id = l.route_department
      AND r.id IN (c.advisor_id, c.co_advisor_id))
    OR (l.applicant_role = 'teacher' AND r.role = 'hod' AND r.department_id = l.route_department AND r.id = d.hod_id)
    OR (l.applicant_role = 'hod' AND r.role = 'admin')
  )
  WHERE r.active = 1 AND r.account_status = 'active' AND r.id <> l.applicant_id
`

function assignedClasses(db, user) {
  return db.prepare(`SELECT id, name FROM classes WHERE status = 'active' AND department_id = ?
    AND (advisor_id = ? OR co_advisor_id = ?) ORDER BY year, section`).all(user.departmentId, user.id, user.id)
}

function requireDepartment(db, user) {
  if (!db.prepare('SELECT 1 FROM departments WHERE id = ? AND hod_id = ?').get(user.departmentId, user.id)) {
    throw new AppError(403, 'You are not assigned to this department.')
  }
}

function scopeFor(db, user, scope) {
  if (scope === 'mine' && user.role !== 'admin') return ['l.applicant_id = ?', user.id]
  if (scope === 'overview') {
    if (user.role === 'admin') return ['1 = 1']
    if (user.role === 'hod') {
      requireDepartment(db, user)
      return ["l.applicant_role = 'student' AND l.route_department = ?", user.departmentId]
    }
  }
  if (scope === 'requests' && user.role !== 'student') {
    if (user.role === 'teacher' && !assignedClasses(db, user).length) {
      throw new AppError(403, 'Only assigned advisors can view student leave requests.')
    }
    if (user.role === 'hod') requireDepartment(db, user)
    return [`l.id IN (SELECT requestId FROM (${reviewers}) WHERE reviewerId = ?)`, user.id]
  }
  throw new AppError(403, 'You cannot access these leave records.')
}

function listLeave(db, user, scope, status, summaryOnly = false) {
  const [condition, ...params] = scopeFor(db, user, scope)
  const where = `WHERE ${condition}${status ? ' AND l.status = ?' : ''}`
  if (status) params.push(status)
  if (summaryOnly) {
    return db.prepare(`${routedLeave} SELECT COUNT(*) AS total,
      COUNT(*) FILTER (WHERE status = 'pending') AS pending,
      COUNT(*) FILTER (WHERE status = 'approved') AS approved,
      COUNT(*) FILTER (WHERE status = 'rejected') AS rejected,
      COUNT(*) FILTER (WHERE status = 'withdrawn') AS withdrawn
      FROM routed l ${where}`).get(...params)
  }
  const history = scope === 'mine' || scope === 'overview' && user.role === 'admin'
  const context = history
    ? 'l.department_id AS departmentId, l.class_id AS classId, l.department_name AS departmentName, l.class_name AS className'
    : 'l.route_department AS departmentId, l.route_class AS classId, d.name AS departmentName, c.name AS className'
  return db.prepare(`${routedLeave}
    SELECT l.id, l.applicant_id AS applicantId, u.name AS applicantName, u.login_id AS loginId,
      l.applicant_role AS role, ${context}, l.leave_type AS leaveType, l.reason, l.status,
      l.start_date AS startDate, l.end_date AS endDate, julianday(l.end_date) - julianday(l.start_date) + 1 AS days,
      l.reviewed_by AS reviewedBy, r.name AS reviewerName, l.review_remarks AS reviewRemarks,
      l.reviewed_at AS reviewedAt, l.created_at AS createdAt, l.updated_at AS updatedAt
    FROM routed l JOIN users u ON u.id = l.applicant_id LEFT JOIN users r ON r.id = l.reviewed_by
    LEFT JOIN departments d ON d.id = l.route_department LEFT JOIN classes c ON c.id = l.route_class
    ${where} ORDER BY l.created_at DESC, l.id`).all(...params)
}

function notify(db, id, recipients, title, message) {
  const insert = db.prepare(`INSERT INTO notifications
    (id, title, message, notification_type, related_entity_type, related_entity_id, target_type, target_user_id, date, created_at)
    VALUES (?, ?, ?, 'leave', 'leave_request', ?, 'user', ?, ?, ?)`)
  for (const recipient of recipients) insert.run(uid('n'), title, message, id, recipient, today(), nowIso())
}

function reviewerIds(db, id) {
  return db.prepare(`${routedLeave} ${reviewers} AND l.id = ?`).all(id).map(row => row.reviewerId)
}

function studentClass(db, user) {
  const cls = db.prepare(`SELECT c.id, c.name FROM students s JOIN users a ON a.id = s.user_id
    JOIN classes c ON c.id = (${currentClass})
    WHERE s.user_id = ? AND NOT EXISTS (
      SELECT 1 FROM student_academic_records WHERE student_id = s.user_id AND status = 'graduated'
    )`).get(user.id)
  if (!cls) throw new AppError(409, 'An active class is required. Contact your department.')
  return cls
}

function submitLeave(db, user, { leaveType, startDate, endDate, reason }) {
  // Take the SQLite write lock before checking the inclusive date range.
  return db.transaction(() => {
    const overlap = db.prepare(`SELECT 1 FROM leave_requests WHERE applicant_id = ?
      AND status IN ('pending','approved') AND start_date <= ? AND end_date >= ?`).get(user.id, endDate, startDate)
    if (overlap) throw new AppError(409, 'These dates overlap a pending or approved request.', [
      { path: ['startDate'], message: 'Choose dates outside your pending or approved leave.' },
    ])
    const cls = user.role === 'student' ? studentClass(db, user) : null
    const dept = db.prepare('SELECT name FROM departments WHERE id = ?').get(user.departmentId)
    if (!dept && user.role !== 'hod') throw new AppError(409, 'Contact the administrator for a department assignment.')
    const id = uid('leave')
    const now = nowIso()
    db.prepare(`INSERT INTO leave_requests
      (id, applicant_id, applicant_role, department_id, department_name, class_id, class_name,
       leave_type, start_date, end_date, reason, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
      id, user.id, user.role, user.departmentId || null, dept?.name || null, cls?.id || null, cls?.name || null,
      leaveType, startDate, endDate, reason, now, now,
    )
    const recipients = reviewerIds(db, id)
    if (!recipients.length) throw new AppError(409, 'No active reviewer is assigned. Contact the administrator.')
    notify(db, id, recipients, 'New leave request', `${user.name} requested leave from ${startDate} to ${endDate}.`)
    return { id, status: 'pending' }
  }).immediate()
}

function transitionLeave(db, user, id, status, remarks = '') {
  return db.transaction(() => {
    const row = db.prepare(`${routedLeave} SELECT * FROM routed WHERE id = ?`).get(id)
    if (!row) throw new AppError(404, 'Leave request not found.')
    const withdrawing = status === 'withdrawn'
    const recipients = reviewerIds(db, id)
    if (withdrawing ? user.id !== row.applicant_id : !recipients.includes(user.id)) {
      throw new AppError(403, 'You cannot perform this action on that leave request.')
    }
    const now = nowIso()
    const result = db.prepare(`UPDATE leave_requests SET status = ?, reviewed_by = ?, review_remarks = ?,
      reviewed_at = ?, updated_at = ?, closed_department_id = ?, closed_class_id = ?
      WHERE id = ? AND status = 'pending'`).run(
      status, withdrawing ? null : user.id, remarks, withdrawing ? null : now, now, row.route_department, row.route_class, id,
    )
    if (!result.changes) throw new AppError(409, 'This request is no longer pending. Refresh your leave history.')
    const dates = `${row.start_date} to ${row.end_date}`
    if (withdrawing) {
      notify(db, id, recipients, 'Leave request withdrawn', `${user.name} withdrew the request for ${dates}.`)
    } else {
      notify(db, id, [row.applicant_id], `Leave request ${status}`, `${user.name} ${status} your request for ${dates}.`)
    }
    return { id, status }
  }).immediate()
}

// Follow the current attendance roster, even if the applicant has since moved.
// Attendance markers only need the indicator, never reasons or review remarks.
function attendanceLeave(db, user, date, classId) {
  const params = [date]
  let roster
  if (user.role === 'teacher') {
    if (!assignedClasses(db, user).some(cls => cls.id === classId)) {
      throw new AppError(403, 'Choose a class you advise.')
    }
    roster = `u.role = 'student' AND EXISTS (
      SELECT 1 FROM students s JOIN classes c ON c.id = ?
      WHERE s.user_id = u.id AND u.department_id = c.department_id
        AND (s.class_id = c.id OR (s.class_id IS NULL AND s.year = c.year AND s.section = c.section))
        AND NOT EXISTS (SELECT 1 FROM student_academic_records WHERE student_id = u.id AND status = 'graduated')
    )`
    params.push(classId)
  } else if (user.role === 'hod') {
    requireDepartment(db, user)
    roster = "u.role = 'teacher' AND u.department_id = ?"
    params.push(user.departmentId)
  } else if (user.role === 'admin') {
    roster = "u.role = 'hod'"
  } else {
    throw new AppError(403, 'Access denied.')
  }
  return db.prepare(`SELECT l.applicant_id AS userId,
    CASE WHEN l.leave_type = 'On Duty (OD)' THEN 'On Duty' ELSE 'Approved Leave' END AS indicator
    FROM leave_requests l JOIN users u ON u.id = l.applicant_id AND u.role = l.applicant_role
    WHERE l.status = 'approved' AND ? BETWEEN l.start_date AND l.end_date
      AND u.active = 1 AND u.account_status = 'active' AND ${roster}`).all(...params)
}

module.exports = { submitLeave, transitionLeave, listLeave, attendanceLeave }
