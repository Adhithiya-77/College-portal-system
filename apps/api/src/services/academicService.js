const { createHash } = require('node:crypto')
const { AppError } = require('../utils/errors')
const { uid } = require('../utils/ids')
const { nowIso } = require('../utils/dates')

function years(db) {
  return db.prepare(`SELECT id, name, start_date AS startDate, end_date AS endDate,
    first_start AS firstStart, first_end AS firstEnd, second_start AS secondStart,
    second_end AS secondEnd, active_term AS activeTerm FROM academic_years ORDER BY start_date`).all()
}

function saveYear(db, data, id) {
  const calendar = years(db)
  const existing = calendar.find(y => y.id === id)
  const active = calendar.find(y => y.activeTerm)
  if (id && !existing) throw new AppError(404, 'Academic year not found.')
  if (calendar.some(y => y.id !== id && y.name.toLowerCase() === data.name.toLowerCase())) {
    throw new AppError(409, 'Academic year name is already in use.')
  }
  if (existing && calendar.some(y => y.id !== id && (existing.startDate < y.startDate) !== (data.startDate < y.startDate))) {
    throw new AppError(409, 'Changing dates cannot reorder academic years.')
  }
  if (calendar.some(y => y.id !== id && y.startDate <= data.endDate && y.endDate >= data.startDate)) {
    throw new AppError(409, 'Academic years cannot overlap.')
  }
  if (active && (existing?.endDate < active.startDate || (id !== active.id && data.startDate < active.startDate))) {
    throw new AppError(409, 'Previous academic years are read-only.')
  }
  if (existing?.activeTerm === 2 && (existing.firstStart !== data.firstStart || existing.firstEnd !== data.firstEnd)) {
    throw new AppError(409, 'First Term has closed. Its dates cannot change.')
  }
  if (id) {
    db.prepare(`UPDATE academic_years SET name=@name, start_date=@startDate, end_date=@endDate,
      first_start=@firstStart, first_end=@firstEnd, second_start=@secondStart, second_end=@secondEnd
      WHERE id=@id`).run({ ...data, id })
  } else {
    id = uid('ay')
    db.prepare(`INSERT INTO academic_years (id,name,start_date,end_date,first_start,first_end,second_start,second_end)
      VALUES (@id,@name,@startDate,@endDate,@firstStart,@firstEnd,@secondStart,@secondEnd)`).run({ ...data, id })
  }
  return { id }
}

// Called inside student and class mutations. A change of section or department
// retains the student's actual term, even when the college calendar has advanced.
function syncAllocations(db, studentId = null) {
  const active = db.prepare('SELECT id,active_term FROM academic_years WHERE active_term IS NOT NULL').get()
  if (!active) return
  const changes = db.prepare(`SELECT s.user_id AS studentId, u.department_id AS departmentId,
      s.year AS studyYear, s.section, c.id AS classId, c.name AS className,
      r.id AS previousId, r.academic_year_id AS yearId, r.term
    FROM students s JOIN users u ON u.id=s.user_id
    LEFT JOIN classes c ON c.department_id=u.department_id AND c.year=s.year AND c.section=s.section
      AND c.status='active' AND c.id=COALESCE(s.class_id, (
        SELECT MIN(id) FROM classes WHERE department_id=u.department_id AND year=s.year
          AND section=s.section AND status='active' HAVING COUNT(*)=1
      ))
    LEFT JOIN student_academic_records r ON r.student_id=s.user_id AND r.status IN ('active','graduated')
    WHERE u.department_id IS NOT NULL AND (@studentId IS NULL OR s.user_id=@studentId)
      AND (r.id IS NULL OR (r.status='active' AND (r.department_id<>u.department_id
        OR r.class_id IS NOT c.id OR r.class_name IS NOT c.name OR r.section<>s.section)))`).all({ studentId })
  const finish = db.prepare("UPDATE student_academic_records SET status='transferred' WHERE id=?")
  const insert = allocationInsert(db)
  const now = nowIso()
  for (const row of changes) {
    if (row.previousId) finish.run(row.previousId)
    insert.run(uid('ar'), row.studentId, row.departmentId, row.yearId || active.id, row.term || active.active_term,
      row.studyYear, row.classId, row.className, row.section, now)
  }
}

function allocationInsert(db) {
  return db.prepare(`INSERT INTO student_academic_records
    (id,student_id,department_id,academic_year_id,term,study_year,class_id,class_name,section,status,created_at)
    VALUES (?,?,?,?,?,?,?,?,?,'active',?)`)
}

function activate(db, yearId, term) {
  const calendar = years(db)
  const next = calendar.find(y => y.id === yearId)
  const current = calendar.find(y => y.activeTerm)
  if (!next) throw new AppError(404, 'Academic year not found.')
  if (current && (next.startDate < current.startDate || (current.id === yearId && term < current.activeTerm))) {
    throw new AppError(409, 'A closed term cannot be reopened.')
  }
  db.prepare('UPDATE academic_years SET active_term=NULL WHERE active_term IS NOT NULL').run()
  db.prepare('UPDATE academic_years SET active_term=? WHERE id=?').run(term, yearId)
  db.prepare(`UPDATE subject_offerings AS o SET snapshot=(
      SELECT json_object('code',code,'name',name,'credits',credits,'type',type) FROM subjects WHERE id=o.subject_id
    ) WHERE snapshot IS NULL AND (academic_year_id IN (SELECT id FROM academic_years WHERE end_date < ?)
      OR (academic_year_id=? AND term < ?))`).run(next.startDate, yearId, term)
  syncAllocations(db)
  return { id: yearId, term }
}

const recordSelect = `SELECT r.id, r.student_id AS studentId, s.register_no AS registerNo, u.name,
  d.code AS department, d.id AS departmentId, y.name AS academicYear, y.id AS yearId,
  r.term, r.study_year AS studyYear, r.semester, r.class_id AS classId, r.class_name AS className,
  r.section, r.status, r.created_at AS createdAt, u.active AS enabled
  FROM student_academic_records r JOIN academic_years y ON y.id=r.academic_year_id
  JOIN students s ON s.user_id=r.student_id JOIN users u ON u.id=r.student_id
  JOIN departments d ON d.id=r.department_id`

function overview(db) {
  const calendar = years(db)
  const active = calendar.find(y => y.activeTerm)
  const records = db.prepare(`${recordSelect} ORDER BY r.created_at DESC, s.register_no`).all()
  const semesters = [1,2,3,4].map(studyYear => ({
    id: studyYear, studyYear, semester: active ? studyYear * 2 - 2 + active.activeTerm : null,
    count: records.filter(r => active && r.enabled && r.status === 'active' && r.yearId === active.id
      && r.term === active.activeTerm && r.studyYear === studyYear).length,
  }))
  const history = db.prepare(`SELECT p.id, p.type, p.performed_at AS performedAt, a.name AS performedBy,
      u.name, s.register_no AS registerNo, d.code AS department, y.name AS academicYear,
      r.semester, r.class_name AS className, ny.name AS targetYear, n.semester AS targetSemester,
      n.class_name AS targetClass
    FROM academic_progressions p JOIN users a ON a.id=p.performed_by
    JOIN student_academic_records r ON r.id=p.previous_id JOIN students s ON s.user_id=r.student_id
    JOIN users u ON u.id=r.student_id JOIN departments d ON d.id=r.department_id
    JOIN academic_years y ON y.id=r.academic_year_id
    LEFT JOIN student_academic_records n ON n.id=p.next_id LEFT JOIN academic_years ny ON ny.id=n.academic_year_id
    ORDER BY p.performed_at DESC, s.register_no`).all()
  return { years: calendar, semesters, records, history }
}

function preview(db, { sourceYearId, term, targetYearId }) {
  const calendar = years(db)
  const source = calendar.find(y => y.id === sourceYearId)
  const active = calendar.find(y => y.activeTerm)
  if (!source || !active || source.startDate > active.startDate || (source.id === active.id && term > active.activeTerm)) {
    throw new AppError(400, 'Choose a current or previously activated cohort.')
  }
  const target = term === 1 ? source : calendar.find(y => y.startDate > source.endDate)
  if (!target || target.id !== targetYearId) {
    throw new AppError(400, 'Choose the next configured academic year for annual progression.')
  }
  const targetTerm = term === 1 ? 2 : 1
  const records = db.prepare(`${recordSelect} WHERE r.status='active' AND r.academic_year_id=? AND r.term=?
    ORDER BY d.code, r.study_year, s.register_no`).all(sourceYearId, term)
  const findClass = db.prepare(`SELECT id,name FROM classes WHERE department_id=? AND year=? AND section=? AND status='active'`)
  const rows = records.map(r => {
    const graduating = r.semester === 8
    const targetStudyYear = graduating ? null : r.studyYear + term - 1
    const classes = graduating ? [] : findClass.all(r.departmentId, String(targetStudyYear), r.section)
    const destination = classes.length === 1 ? classes[0] : null
    return {
      ...r, graduating, targetStudyYear, targetSemester: graduating ? null : r.semester + 1,
      targetClassId: destination?.id || null, targetClass: destination?.name || null,
      issue: !r.enabled ? 'Inactive student' : graduating || destination ? '' :
        `Expected one active Year ${targetStudyYear} class for Section ${r.section}`,
    }
  })
  const plan = { source, term, target, targetTerm, active, rows }
  const version = createHash('sha256').update(JSON.stringify(plan)).digest('hex')
  return { ...plan, version }
}

// Re-read under the write lock so a stale roster or changed target never moves
// students the administrator did not review.
function progress(db, data, actorId) {
  const plan = preview(db, data)
  if (data.version !== plan.version) throw new AppError(409, 'The preview has changed. Review it again.')
  const excluded = new Set(data.excluded)
  const selected = plan.rows.filter(r => !excluded.has(r.studentId) && r.enabled)
  if (!selected.length) throw new AppError(409, 'No eligible students remain in this cohort.')
  if (selected.some(r => r.issue)) throw new AppError(409, 'Resolve missing or ambiguous classes or exclude those students.')
  if (selected.some(r => r.graduating) && !data.confirmGraduation) {
    throw new AppError(400, 'Explicitly confirm graduation for the selected fourth-year students.')
  }

  const now = nowIso()
  const finish = db.prepare("UPDATE student_academic_records SET status=? WHERE id=? AND status='active'")
  const move = db.prepare('UPDATE students SET year=?, class_id=? WHERE user_id=?')
  const insert = allocationInsert(db)
  const log = db.prepare(`INSERT INTO academic_progressions (id,previous_id,next_id,type,performed_by,performed_at)
    VALUES (?,?,?,?,?,?)`)
  for (const r of selected) {
    const nextId = r.graduating ? null : uid('ar')
    if (!finish.run(r.graduating ? 'graduated' : 'completed', r.id).changes) {
      throw new AppError(409, 'Student has already progressed.')
    }
    if (!r.graduating) {
      move.run(String(r.targetStudyYear), r.targetClassId, r.studentId)
      insert.run(nextId, r.studentId, r.departmentId, plan.target.id, plan.targetTerm,
        r.targetStudyYear, r.targetClassId, r.targetClass, r.section, now)
    }
    log.run(uid('ap'), r.id, nextId, r.graduating ? 'graduation' : data.term === 1 ? 'semester' : 'year', actorId, now)
  }
  if (plan.target.startDate > plan.active.startDate ||
      (plan.target.id === plan.active.id && plan.targetTerm > plan.active.activeTerm)) {
    activate(db, plan.target.id, plan.targetTerm)
  }
  return { count: selected.length, graduated: selected.filter(r => r.graduating).length }
}

module.exports = { years, saveYear, syncAllocations, activate, recordSelect, overview, preview, progress }
