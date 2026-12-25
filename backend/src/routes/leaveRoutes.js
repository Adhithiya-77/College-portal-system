const express = require('express')
const { z } = require('zod')
const { getDb } = require('../db/connection')
const { LEAVE_TYPES } = require('../db/schema')
const { authenticate, authorizeRoles } = require('../middleware/auth')
const { validateBody } = require('../middleware/validate')
const { AppError, asyncHandler } = require('../utils/errors')
const { submitLeave, transitionLeave, listLeave, attendanceLeave } = require('../services/leaveService')

const router = express.Router()
const date = z.string().date('Enter a valid calendar date.').refine(value => !value.startsWith('0000-'), 'Invalid year.')
const application = z.object({
  leaveType: z.enum(LEAVE_TYPES, { errorMap: () => ({ message: 'Select a supported leave type.' }) }),
  startDate: date,
  endDate: date,
  reason: z.string().trim().min(1, 'Enter the reason for leave.'),
}).strict().refine(body => body.endDate >= body.startDate, {
  path: ['endDate'], message: 'To date must be on or after the from date.',
})
const status = z.enum(['pending', 'approved', 'rejected', 'withdrawn']).optional()
const scope = z.enum(['mine', 'requests', 'overview'])

function query(schema, values) {
  const result = z.object(schema).strict().safeParse(values)
  if (!result.success) throw new AppError(400, result.error.issues[0].message, result.error.issues)
  return result.data
}

router.use(authenticate)

router.post('/', authorizeRoles('student', 'teacher', 'hod'), validateBody(application), asyncHandler(async (req, res) => {
  res.status(201).json(submitLeave(getDb(), req.user, req.body))
}))

for (const view of scope.options) {
  router.get('/' + view, asyncHandler(async (req, res) => {
    const filters = query({ status }, req.query)
    res.json(listLeave(getDb(), req.user, view, filters.status))
  }))
}

router.get('/summary', asyncHandler(async (req, res) => {
  const filters = query({ scope: scope.default(req.user.role === 'admin' ? 'overview' : 'mine') }, req.query)
  res.json(listLeave(getDb(), req.user, filters.scope, undefined, true))
}))

router.get('/attendance', asyncHandler(async (req, res) => {
  const filters = query({ date, classId: z.string().min(1).optional() }, req.query)
  res.json(attendanceLeave(getDb(), req.user, filters.date, filters.classId))
}))

function change(action, nextStatus, fields) {
  router.patch('/:id/' + action, validateBody(z.object(fields).strict()), asyncHandler(async (req, res) => {
    res.json(transitionLeave(getDb(), req.user, req.params.id, nextStatus, req.body.remarks))
  }))
}

change('approve', 'approved', { remarks: z.string().trim().optional() })
change('reject', 'rejected', { remarks: z.string({ required_error: 'Rejection remarks are required.' }).trim().min(1, 'Rejection remarks are required.') })
change('withdraw', 'withdrawn', {})

module.exports = router
