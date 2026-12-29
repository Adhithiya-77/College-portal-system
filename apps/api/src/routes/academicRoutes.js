const express = require('express')
const { z } = require('zod')
const { getDb } = require('../db/connection')
const { SUBJECT_TYPES } = require('../db/academicSchema')
const { authenticate, authorizeRoles, assertDepartmentAccess } = require('../middleware/auth')
const { validateBody } = require('../middleware/validate')
const { recordAudit } = require('../utils/audit')
const { AppError } = require('../utils/errors')
const academic = require('../services/academicService')
const subjects = require('../services/subjectService')

const router = express.Router()
const admin = authorizeRoles('admin')
const hod = authorizeRoles('hod')
const id = z.string().trim().min(1).max(100)
const date = z.string().date('Enter a valid calendar date.')
const term = z.number().int().min(1).max(2)
const yearSchema = z.object({
  name: z.string().trim().min(1, 'Enter an academic year name.').max(60),
  startDate: date, endDate: date, firstStart: date, firstEnd: date, secondStart: date, secondEnd: date,
}).strict().superRefine((y, ctx) => {
  const flag = (key, message) => ctx.addIssue({ code: z.ZodIssueCode.custom, path: [key], message })
  if (y.endDate < y.startDate) return flag('endDate', 'Academic year end date cannot be before its start date.')
  if (y.endDate === y.startDate) return flag('endDate', 'Allow at least two days for two separate terms.')
  for (const [key, label] of Object.entries({
    firstStart: 'First term start', firstEnd: 'First term end',
    secondStart: 'Second term start', secondEnd: 'Second term end',
  })) {
    if (y[key] < y.startDate) flag(key, label + ' date cannot be before the academic year start date.')
    if (y[key] > y.endDate) flag(key, label + ' date cannot exceed the academic year end date.')
  }
  if (y.firstEnd < y.firstStart) flag('firstEnd', 'First term end date cannot be before its start date.')
  if (y.secondStart <= y.firstEnd) flag('secondStart', 'Second term must start after the first term ends.')
  if (y.secondEnd < y.secondStart) flag('secondEnd', 'Second term end date cannot be before its start date.')
})
const progression = z.object({ sourceYearId: id, term, targetYearId: id })
const confirmation = progression.extend({
  version: id, confirmed: z.literal(true), excluded: z.array(id), confirmGraduation: z.boolean().optional(),
}).strict()
const subjectSchema = z.object({
  code: z.string().trim().min(1, 'Subject code is required.').max(40).toUpperCase(),
  name: z.string().trim().min(1, 'Subject name is required.').max(160),
  credits: z.number().finite().nonnegative('Credits cannot be negative.'),
  type: z.enum(SUBJECT_TYPES),
}).strict()
const offering = z.object({
  subjectId: id, yearId: id, studyYear: z.number().int().min(1).max(4),
  semester: z.number().int().min(1).max(8), teacherId: id.nullable().optional(),
}).strict()
const faculty = z.object({
  teacherId: id.nullable(), previousAssignmentId: id.nullable().optional(), confirmed: z.boolean().optional(),
}).strict()

// All synchronous writes, including their audit entries, commit as a unit.
function write(action, entityType, change, status = 200) {
  return (req, res) => {
    const db = getDb()
    const result = db.transaction(() => {
      if (req.user.role === 'hod') assertDepartmentAccess(req.user, req.user.departmentId)
      const result = change(db, req)
      recordAudit(db, {
        actor: req.user, action, entityType, entityId: result.id || null,
        departmentId: req.user.departmentId, ipAddress: req.ip,
        summary: `${req.user.name} · ${action} · ${entityType}`, details: result,
      })
      return result
    }).immediate()
    res.status(status).json(result)
  }
}

router.use(authenticate)
router.get('/overview', admin, (req, res) => res.json(academic.overview(getDb())))
router.post('/years', admin, validateBody(yearSchema),
  write('CREATE', 'academic_year', (db, req) => academic.saveYear(db, req.body), 201))
router.put('/years/:id', admin, validateBody(yearSchema),
  write('UPDATE', 'academic_year', (db, req) => academic.saveYear(db, req.body, req.params.id)))
router.post('/years/:id/activate', admin, validateBody(z.object({ term, confirmed: z.literal(true) }).strict()),
  write('ACTIVATE', 'academic_term', (db, req) => academic.activate(db, req.params.id, req.body.term)))
router.post('/progression/preview', admin, validateBody(progression.strict()),
  (req, res) => res.json(academic.preview(getDb(), req.body)))
router.post('/progression/confirm', admin, validateBody(confirmation),
  write('PROGRESS', 'academic_records', (db, req) => academic.progress(db, req.body, req.user.id)))

router.get('/subjects', authorizeRoles('hod','admin'), (req, res) => {
  const departmentId = req.query.departmentId || req.user.departmentId
  assertDepartmentAccess(req.user, departmentId)
  if (!id.safeParse(departmentId).success) throw new AppError(400, 'Select a department.')
  res.json(subjects.catalogue(getDb(), departmentId))
})
router.post('/subjects', hod, validateBody(subjectSchema),
  write('CREATE', 'subject', (db, req) => subjects.saveSubject(db, req.user.departmentId, req.body), 201))
router.put('/subjects/:id', hod, validateBody(subjectSchema),
  write('UPDATE', 'subject', (db, req) => subjects.saveSubject(db, req.user.departmentId, req.body, req.params.id)))
router.post('/subjects/:id/archive', hod,
  write('ARCHIVE', 'subject', (db, req) => subjects.archive(db, req.user.departmentId, req.params.id)))
router.post('/offerings', hod, validateBody(offering),
  write('CREATE', 'subject_offering', (db, req) => subjects.offer(db, req.user.departmentId, req.body), 201))
router.put('/offerings/:id/faculty', hod, validateBody(faculty),
  write('ASSIGN', 'faculty', (db, req) => subjects.assign(db, req.user.departmentId, req.params.id, req.body)))

router.get('/my-subjects', authorizeRoles('teacher'), (req, res) => res.json(subjects.teacherSubjects(getDb(), req.user)))
router.get('/me', authorizeRoles('student'), (req, res) => res.json(subjects.studentAcademics(getDb(), req.user.id)))

module.exports = router
