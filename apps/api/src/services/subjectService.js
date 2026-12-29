const { AppError } = require('../utils/errors')
const { uid } = require('../utils/ids')
const { nowIso } = require('../utils/dates')
const { years, recordSelect } = require('./academicService')
const { SUBJECT_TYPES } = require('../db/academicSchema')

const offeringSelect = `SELECT o.id, o.subject_id AS subjectId, s.department_id AS departmentId,
  COALESCE(json_extract(o.snapshot,'$.code'),s.code) AS code,
  COALESCE(json_extract(o.snapshot,'$.name'),s.name) AS name,
  COALESCE(json_extract(o.snapshot,'$.type'),s.type) AS type,
  COALESCE(json_extract(o.snapshot,'$.credits'),s.credits) AS credits,
  y.id AS yearId, y.name AS academicYear, o.term, o.study_year AS studyYear, o.semester,
  o.snapshot IS NOT NULL AS closed, a.id AS assignmentId, a.teacher_id AS teacherId,
  u.name AS faculty, u.login_id AS employeeId, a.assigned_at AS assignedAt
  FROM subject_offerings o JOIN subjects s ON s.id=o.subject_id
  JOIN academic_years y ON y.id=o.academic_year_id
  LEFT JOIN faculty_assignments a ON a.offering_id=o.id AND a.ended_at IS NULL
  LEFT JOIN users u ON u.id=a.teacher_id`

const facultySelect = `SELECT u.id, u.name, u.login_id AS employeeId, t.designation, d.code AS department
  FROM teachers t JOIN users u ON u.id=t.user_id JOIN departments d ON d.id=u.department_id
  WHERE u.role='teacher' AND u.active=1 AND u.account_status='active' AND u.department_id=?`

function catalogue(db, departmentId) {
  const subjects = db.prepare(`SELECT id, code, name, type, credits, status, department_id AS departmentId
    FROM subjects WHERE department_id=? ORDER BY code`).all(departmentId)
  const offerings = db.prepare(`${offeringSelect} WHERE s.department_id=? ORDER BY y.start_date DESC,o.semester,code`).all(departmentId)
  const history = db.prepare(`SELECT a.id, a.offering_id AS offeringId, u.name, u.login_id AS employeeId,
      a.assigned_at AS assignedAt, a.ended_at AS endedAt
    FROM faculty_assignments a JOIN subject_offerings o ON o.id=a.offering_id
    JOIN subjects s ON s.id=o.subject_id JOIN users u ON u.id=a.teacher_id
    WHERE s.department_id=? ORDER BY a.assigned_at DESC`).all(departmentId)
  const faculty = db.prepare(`${facultySelect} ORDER BY u.name`).all(departmentId)
  const workload = db.prepare(`SELECT a.teacher_id AS teacherId, o.academic_year_id AS yearId,
      o.study_year AS studyYear, o.semester, COUNT(*) AS count
    FROM faculty_assignments a JOIN subject_offerings o ON o.id=a.offering_id
    JOIN subjects s ON s.id=o.subject_id WHERE s.department_id=? AND a.ended_at IS NULL
    GROUP BY a.teacher_id,o.academic_year_id,o.semester`).all(departmentId)
  return { years: years(db), types: SUBJECT_TYPES, subjects, offerings, faculty, workload, history }
}

function findSubject(db, departmentId, id) {
  const subject = db.prepare('SELECT * FROM subjects WHERE id=? AND department_id=?').get(id, departmentId)
  if (!subject) throw new AppError(404, 'Department subject not found.')
  if (subject.status !== 'active') throw new AppError(409, 'This subject is archived.')
  return subject
}

function saveSubject(db, departmentId, data, id) {
  const now = nowIso()
  if (id) findSubject(db, departmentId, id)
  if (db.prepare('SELECT 1 FROM subjects WHERE code=? AND department_id=? AND id<>?').get(data.code, departmentId, id || '')) {
    throw new AppError(409, 'Subject code already exists in this department.')
  }
  if (id) {
    db.prepare(`UPDATE subjects SET code=?,name=?,credits=?,type=?,updated_at=? WHERE id=?`)
      .run(data.code,data.name,data.credits,data.type,now,id)
  } else {
    id = uid('sub')
    db.prepare(`INSERT INTO subjects (id,department_id,code,name,credits,type,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?)`).run(id,departmentId,data.code,data.name,data.credits,data.type,now,now)
  }
  return { id }
}

function archive(db, departmentId, id) {
  findSubject(db, departmentId, id)
  db.prepare("UPDATE subjects SET status='archived',updated_at=? WHERE id=?").run(nowIso(), id)
  return { id }
}

function offer(db, departmentId, { subjectId, yearId, semester, studyYear, teacherId }) {
  findSubject(db, departmentId, subjectId)
  const term = semester - 2 * studyYear + 2
  if (![1,2].includes(term)) throw new AppError(400, 'Semester must match year of study.')
  const calendar = years(db)
  const year = calendar.find(y => y.id === yearId)
  const active = calendar.find(y => y.activeTerm)
  if (!year) throw new AppError(400, 'Academic year not found.')
  if (active && (year.startDate < active.startDate || (active.id === yearId && term < active.activeTerm))) {
    throw new AppError(409, 'Closed terms are read-only.')
  }
  if (db.prepare('SELECT 1 FROM subject_offerings WHERE subject_id=? AND academic_year_id=? AND semester=?')
    .get(subjectId,yearId,semester)) throw new AppError(409, 'Subject already offered in this semester.')
  const id = uid('off')
  db.prepare(`INSERT INTO subject_offerings (id,subject_id,academic_year_id,term,study_year,created_at)
    VALUES (?,?,?,?,?,?)`).run(id,subjectId,yearId,term,studyYear,nowIso())
  if (teacherId) assign(db, departmentId, id, { teacherId })
  return { id }
}

function assign(db, departmentId, id, { teacherId, previousAssignmentId, confirmed }) {
  const offering = db.prepare(`${offeringSelect} WHERE o.id=? AND s.department_id=?`).get(id,departmentId)
  if (!offering) throw new AppError(404, 'Department offering not found.')
  if (offering.closed) throw new AppError(409, 'Closed terms are read-only.')
  if ((previousAssignmentId || null) !== offering.assignmentId || teacherId === offering.teacherId) {
    throw new AppError(409, 'Check the current faculty assignment before making this change.')
  }
  if (offering.teacherId && !confirmed) throw new AppError(400, 'Confirm replacement or removal of the current faculty.')
  if (teacherId && !db.prepare(`${facultySelect} AND u.id=?`).get(departmentId, teacherId)) {
    throw new AppError(400, 'Choose an active teacher from your department.')
  }
  const now = nowIso()
  if (offering.assignmentId) db.prepare('UPDATE faculty_assignments SET ended_at=? WHERE id=?').run(now, offering.assignmentId)
  const assignmentId = teacherId ? uid('fa') : null
  if (teacherId) db.prepare(`INSERT INTO faculty_assignments (id,offering_id,teacher_id,assigned_at)
    VALUES (?,?,?,?)`).run(assignmentId,id,teacherId,now)
  return { id, assignmentId }
}

function studentAcademics(db, studentId) {
  const records = db.prepare(`${recordSelect} WHERE r.student_id=? ORDER BY r.created_at DESC,r.rowid DESC`).all(studentId)
  const current = records.find(r => r.status === 'active' || r.status === 'graduated') || null
  const subjects = current?.status === 'active' ? db.prepare(`${offeringSelect}
    WHERE s.department_id=? AND o.academic_year_id=? AND o.semester=? ORDER BY code`)
    .all(current.departmentId,current.yearId,current.semester) : []
  return { current, subjects, history: records.filter(r => r.status !== 'active') }
}

function teacherSubjects(db, user) {
  const current = years(db).find(y => y.activeTerm) || null
  const offerings = db.prepare(`${offeringSelect} WHERE a.teacher_id=? AND s.department_id=?
    AND (y.active_term IS NOT NULL OR EXISTS (SELECT 1 FROM student_academic_records r
      WHERE r.status='active' AND r.academic_year_id=y.id AND r.semester=o.semester AND r.department_id=s.department_id))
    ORDER BY y.start_date DESC,o.semester,code`).all(user.id,user.departmentId)
  const classes = db.prepare(`SELECT id,name,section FROM classes WHERE status='active' AND department_id=? AND year=? ORDER BY section`)
  const students = db.prepare(`SELECT u.id,u.name,s.register_no AS registerNo,r.section,r.class_name AS className
    FROM student_academic_records r JOIN users u ON u.id=r.student_id JOIN students s ON s.user_id=r.student_id
    WHERE r.department_id=? AND r.academic_year_id=? AND r.semester=? AND r.status='active' AND u.active=1
    ORDER BY r.section,s.register_no`)
  for (const row of offerings) {
    row.classes = classes.all(user.departmentId, String(row.studyYear))
    row.students = students.all(user.departmentId, row.yearId, row.semester)
  }
  return { current, offerings }
}

module.exports = { catalogue, saveSubject, archive, offer, assign, studentAcademics, teacherSubjects }
