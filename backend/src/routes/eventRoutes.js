const express = require('express')
const { z } = require('zod')
const { getDb } = require('../db/connection')
const { authenticate, authorizeRoles, assertDepartmentAccess } = require('../middleware/auth')
const { validateBody } = require('../middleware/validate')
const { assertDepartmentExists } = require('../services/peopleService')
const { AppError, asyncHandler } = require('../utils/errors')
const { serializeEvent, serializeRegistration } = require('../utils/serializers')
const { uid } = require('../utils/ids')
const { today, nowIso } = require('../utils/dates')
const { recordAudit } = require('../utils/audit')

const router = express.Router()

const eventSchema = z.object({
  name: z.string().trim().min(1, 'Event name is required.').max(150),
  category: z.string().trim().max(80).optional().default(''),
  date: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD format for event date.'),
  time: z.string().trim().regex(/^\d{2}:\d{2}$/, 'Use HH:MM format for event time.'),
  endTime: z
    .string()
    .trim()
    .refine((v) => !v || /^\d{2}:\d{2}$/.test(v), 'Use HH:MM format for end time.')
    .optional()
    .default(''),
  registrationDeadline: z
    .string()
    .trim()
    .refine((v) => !v || /^\d{4}-\d{2}-\d{2}$/.test(v), 'Use YYYY-MM-DD format for registration deadline.')
    .optional()
    .default(''),
  venue: z.string().trim().min(1, 'Venue is required.').max(150),
  organizer: z.string().trim().min(1, 'Organizer is required.').max(150),
  departmentId: z.string().trim().optional().default(''),
  clubId: z.string().trim().optional().default(''),
  capacity: z.coerce.number().int().positive('Capacity must be a whole number above 0.'),
  image: z.string().trim().min(1, 'Image is required.'),
  description: z.string().trim().min(1, 'Description is required.').max(3000),
  status: z.enum(['scheduled', 'cancelled']).optional(),
})

router.use(authenticate)

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const db = getDb()
    let rows
    if (req.user.role === 'admin') {
      rows = db.prepare('SELECT * FROM events ORDER BY date DESC, time ASC').all()
    } else if (req.user.role === 'hod' || req.user.role === 'teacher') {
      rows = req.user.departmentId
        ? db.prepare('SELECT * FROM events WHERE department_id = ? ORDER BY date DESC, time ASC').all(req.user.departmentId)
        : []
    } else {
      rows = db
        .prepare('SELECT * FROM events WHERE department_id IS NULL OR department_id = ? ORDER BY date ASC, time ASC')
        .all(req.user.departmentId || '')
    }
    res.json(rows.map(serializeEvent))
  }),
)

router.get(
  '/my-registrations',
  authorizeRoles('student'),
  asyncHandler(async (req, res) => {
    const db = getDb()
    const rows = db
      .prepare(`
        SELECT er.id AS registration_id, er.date AS registered_date, e.*
        FROM event_registrations er
        JOIN events e ON e.id = er.event_id
        WHERE er.student_id = ?
        ORDER BY e.date ASC, e.time ASC
      `)
      .all(req.user.id)

    res.json(
      rows.map((r) => ({
        registrationId: r.registration_id,
        registeredDate: r.registered_date,
        event: serializeEvent(r),
      })),
    )
  }),
)

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const db = getDb()
    const row = db.prepare('SELECT * FROM events WHERE id = ?').get(req.params.id)
    if (!row) throw new AppError(404, 'Event not found.')

    if (req.user.role !== 'admin' && row.department_id && row.department_id !== req.user.departmentId) {
      throw new AppError(403, 'Access denied.')
    }
    res.json(serializeEvent(row))
  }),
)

router.post(
  '/',
  authorizeRoles('admin', 'hod'),
  validateBody(eventSchema),
  asyncHandler(async (req, res) => {
    const data = req.body
    const db = getDb()

    if (data.date < today()) {
      throw new AppError(400, 'Choose today or a future date.')
    }
    if (data.registrationDeadline && data.registrationDeadline > data.date) {
      throw new AppError(400, 'Registration deadline cannot be after the event date.')
    }

    const departmentId = req.user.role === 'admin' ? data.departmentId || null : req.user.departmentId
    if (req.user.role !== 'admin') {
      if (!departmentId) throw new AppError(403, 'You are not assigned to any department.')
      if (data.departmentId && data.departmentId !== req.user.departmentId) {
        throw new AppError(403, 'You can only create events for your own department.')
      }
    }
    if (departmentId) assertDepartmentExists(db, departmentId)

    let clubId = null
    if (data.clubId) {
      const club = db.prepare('SELECT id FROM clubs WHERE id = ?').get(data.clubId)
      if (!club) throw new AppError(400, 'Associated club does not exist.')
      clubId = club.id
    }

    const id = uid('e')
    const d = today()
    const now = nowIso()

    const tx = db.transaction(() => {
      db.prepare(`
        INSERT INTO events (
          id, name, image, category, date, time, end_time, registration_deadline, venue, organizer, department_id,
          club_id, capacity, description, status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'scheduled', ?, ?)
      `).run(
        id,
        data.name,
        data.image,
        data.category,
        data.date,
        data.time,
        data.endTime,
        data.registrationDeadline,
        data.venue,
        data.organizer,
        departmentId,
        clubId,
        data.capacity,
        data.description,
        now,
        now,
      )

      db.prepare(`
        INSERT INTO notifications (
          id, title, message, notification_type, related_entity_type, related_entity_id,
          target_type, target_department_id, target_year, target_section, target_role, target_user_id,
          announcement_id, date, created_at
        ) VALUES (?, 'New event', ?, 'event', 'event', ?, ?, ?, NULL, NULL, NULL, NULL, NULL, ?, ?)
      `).run(
        uid('n'),
        `${data.name} scheduled for ${data.date} at ${data.venue}.`,
        id,
        departmentId ? 'department' : 'college',
        departmentId,
        d,
        now,
      )

      recordAudit(db, {
        actor: req.user,
        action: 'CREATE',
        entityType: 'event',
        entityId: id,
        departmentId,
        summary: `${req.user.name} added "${data.name}"`,
        ipAddress: req.ip,
      })
    })
    tx()

    const created = db.prepare('SELECT * FROM events WHERE id = ?').get(id)
    res.status(201).json(serializeEvent(created))
  }),
)

router.put(
  '/:id',
  authorizeRoles('admin', 'hod'),
  validateBody(eventSchema),
  asyncHandler(async (req, res) => {
    const data = req.body
    const db = getDb()
    const existing = db.prepare('SELECT * FROM events WHERE id = ?').get(req.params.id)
    if (!existing) throw new AppError(404, 'Event not found.')

    assertDepartmentAccess(req.user, existing.department_id)

    if (data.date < today() && data.date !== existing.date) {
      throw new AppError(400, 'Choose today or a future date.')
    }
    if (data.registrationDeadline && data.registrationDeadline > data.date) {
      throw new AppError(400, 'Registration deadline cannot be after the event date.')
    }

    const departmentId = req.user.role === 'admin' ? data.departmentId || null : req.user.departmentId
    if (req.user.role !== 'admin' && data.departmentId && data.departmentId !== req.user.departmentId) {
      throw new AppError(403, 'You cannot move an event to another department.')
    }
    if (departmentId) assertDepartmentExists(db, departmentId)

    let clubId = null
    if (data.clubId) {
      const club = db.prepare('SELECT id FROM clubs WHERE id = ?').get(data.clubId)
      if (!club) throw new AppError(400, 'Associated club does not exist.')
      clubId = club.id
    }

    const taken = db.prepare('SELECT COUNT(*) AS cnt FROM event_registrations WHERE event_id = ?').get(req.params.id).cnt
    if (data.capacity < taken) {
      throw new AppError(400, `Capacity cannot be below the ${taken} existing registrations.`)
    }

    const d = today()
    const now = nowIso()
    const tx = db.transaction(() => {
      db.prepare(`
        UPDATE events
        SET name = ?, image = ?, category = ?, date = ?, time = ?, end_time = ?, registration_deadline = ?,
            venue = ?, organizer = ?, department_id = ?, club_id = ?, capacity = ?, description = ?, status = ?, updated_at = ?
        WHERE id = ?
      `).run(
        data.name,
        data.image,
        data.category,
        data.date,
        data.time,
        data.endTime,
        data.registrationDeadline,
        data.venue,
        data.organizer,
        departmentId,
        clubId,
        data.capacity,
        data.description,
        data.status || existing.status || 'scheduled',
        now,
        req.params.id,
      )

      const regs = db.prepare('SELECT student_id FROM event_registrations WHERE event_id = ?').all(req.params.id)
      const notifyStmt = db.prepare(`
        INSERT INTO notifications (
          id, title, message, notification_type, related_entity_type, related_entity_id,
          target_type, target_department_id, target_year, target_section, target_role, target_user_id,
          announcement_id, date, created_at
        ) VALUES (?, 'Event updated', ?, 'event', 'event', ?, 'user', NULL, NULL, NULL, NULL, ?, NULL, ?, ?)
      `)
      for (const r of regs) {
        notifyStmt.run(uid('n'), `${data.name} details have been updated.`, req.params.id, r.student_id, d, now)
      }

      recordAudit(db, {
        actor: req.user,
        action: 'UPDATE',
        entityType: 'event',
        entityId: req.params.id,
        departmentId,
        summary: `${req.user.name} updated "${data.name}"`,
        ipAddress: req.ip,
      })
    })
    tx()

    const updated = db.prepare('SELECT * FROM events WHERE id = ?').get(req.params.id)
    res.json(serializeEvent(updated))
  }),
)

router.patch(
  '/:id/cancel',
  authorizeRoles('admin', 'hod'),
  asyncHandler(async (req, res) => {
    const db = getDb()
    const existing = db.prepare('SELECT * FROM events WHERE id = ?').get(req.params.id)
    if (!existing) throw new AppError(404, 'Event not found.')

    assertDepartmentAccess(req.user, existing.department_id)

    if (existing.status === 'cancelled') {
      return res.json(serializeEvent(existing))
    }

    const now = nowIso()
    const d = today()

    const tx = db.transaction(() => {
      db.prepare("UPDATE events SET status = 'cancelled', updated_at = ? WHERE id = ?").run(now, req.params.id)

      const regs = db.prepare('SELECT student_id FROM event_registrations WHERE event_id = ?').all(req.params.id)
      const insertNotif = db.prepare(`
        INSERT INTO notifications (
          id, title, message, notification_type, related_entity_type, related_entity_id,
          target_type, target_department_id, target_year, target_section, target_role, target_user_id,
          announcement_id, date, created_at
        ) VALUES (?, 'Event cancelled', ?, 'event', 'event', ?, 'user', NULL, NULL, NULL, NULL, ?, NULL, ?, ?)
      `)
      for (const r of regs) {
        insertNotif.run(uid('n'), `${existing.name} has been cancelled.`, req.params.id, r.student_id, d, now)
      }

      recordAudit(db, {
        actor: req.user,
        action: 'CANCEL',
        entityType: 'event',
        entityId: req.params.id,
        departmentId: existing.department_id,
        summary: `${req.user.name} cancelled "${existing.name}"`,
        ipAddress: req.ip,
      })
    })
    tx()

    const updated = db.prepare('SELECT * FROM events WHERE id = ?').get(req.params.id)
    res.json(serializeEvent(updated))
  }),
)

router.delete(
  '/:id',
  authorizeRoles('admin', 'hod'),
  asyncHandler(async (req, res) => {
    const db = getDb()
    const existing = db.prepare('SELECT * FROM events WHERE id = ?').get(req.params.id)
    if (!existing) throw new AppError(404, 'Event not found.')

    assertDepartmentAccess(req.user, existing.department_id)

    const tx = db.transaction(() => {
      db.prepare('DELETE FROM events WHERE id = ?').run(req.params.id)
      recordAudit(db, {
        actor: req.user,
        action: 'DELETE',
        entityType: 'event',
        entityId: req.params.id,
        departmentId: existing.department_id,
        summary: `${req.user.name} deleted "${existing.name}"`,
        ipAddress: req.ip,
      })
    })
    tx()

    res.json({ message: 'Event deleted.' })
  }),
)

router.get(
  '/:id/registrations',
  authorizeRoles('admin', 'hod', 'student'),
  asyncHandler(async (req, res) => {
    const db = getDb()
    const event = db.prepare('SELECT * FROM events WHERE id = ?').get(req.params.id)
    if (!event) throw new AppError(404, 'Event not found.')

    if (req.user.role === 'hod') {
      assertDepartmentAccess(req.user, event.department_id)
    }

    if (req.user.role === 'student') {
      if (event.department_id && event.department_id !== req.user.departmentId) {
        throw new AppError(403, 'Access denied.')
      }
      const total = db.prepare('SELECT COUNT(*) AS cnt FROM event_registrations WHERE event_id = ?').get(req.params.id).cnt
      const own = db
        .prepare('SELECT * FROM event_registrations WHERE event_id = ? AND student_id = ?')
        .get(req.params.id, req.user.id)
      return res.json({
        eventId: req.params.id,
        count: total,
        capacity: event.capacity,
        registered: Boolean(own),
        registration: own ? serializeRegistration(own) : null,
      })
    }

    const rows = db
      .prepare(`
        SELECT er.*, u.name AS student_name, u.department_id AS student_department_id,
               s.register_no, s.year, s.section
        FROM event_registrations er
        JOIN users u ON u.id = er.student_id
        JOIN students s ON s.user_id = u.id
        WHERE er.event_id = ?
        ORDER BY er.date DESC, u.name ASC
      `)
      .all(req.params.id)

    res.json(
      rows.map((r) => ({
        id: r.id,
        eventId: r.event_id,
        studentId: r.student_id,
        date: r.date,
        studentName: r.student_name,
        registerNo: r.register_no,
        departmentId: r.student_department_id || '',
        year: r.year,
        section: r.section,
      })),
    )
  }),
)

const registerForEventHandler = asyncHandler(async (req, res) => {
  const db = getDb()
  const d = today()
  const event = db.prepare('SELECT * FROM events WHERE id = ?').get(req.params.id)
  if (!event || event.status === 'cancelled' || event.date < d) {
    throw new AppError(400, 'Registration is closed for this event.')
  }
  if (event.registration_deadline && d > event.registration_deadline) {
    throw new AppError(400, 'Registration deadline has passed.')
  }
  if (event.department_id && event.department_id !== req.user.departmentId) {
    throw new AppError(403, 'This event is for another department.')
  }

  let createdReg = null
  const now = nowIso()

  const tx = db.transaction(() => {
    const existing = db
      .prepare('SELECT * FROM event_registrations WHERE event_id = ? AND student_id = ?')
      .get(req.params.id, req.user.id)
    if (existing) {
      if (req.path.endsWith('/register')) {
        throw new AppError(409, 'You are already registered for this event.')
      }
      createdReg = existing
      return
    }

    const taken = db.prepare('SELECT COUNT(*) AS cnt FROM event_registrations WHERE event_id = ?').get(req.params.id).cnt
    if (taken >= event.capacity) {
      throw new AppError(400, 'This event is full.')
    }

    const regId = uid('r')
    db.prepare('INSERT INTO event_registrations (id, event_id, student_id, date, created_at) VALUES (?, ?, ?, ?, ?)').run(
      regId,
      req.params.id,
      req.user.id,
      d,
      now,
    )

    db.prepare(`
      INSERT INTO notifications (
        id, title, message, notification_type, related_entity_type, related_entity_id,
        target_type, target_department_id, target_year, target_section, target_role, target_user_id,
        announcement_id, date, created_at
      ) VALUES (?, 'Registration confirmed', ?, 'event_registration', 'event', ?, 'user', NULL, NULL, NULL, NULL, ?, NULL, ?, ?)
    `).run(uid('n'), `You are registered for ${event.name}.`, req.params.id, req.user.id, d, now)

    recordAudit(db, {
      actor: req.user,
      action: 'REGISTER_EVENT',
      entityType: 'event_registration',
      entityId: regId,
      departmentId: event.department_id,
      summary: `${req.user.name} registered for "${event.name}"`,
      ipAddress: req.ip,
    })

    createdReg = db.prepare('SELECT * FROM event_registrations WHERE id = ?').get(regId)
  })
  tx()

  res.status(201).json(serializeRegistration(createdReg))
})

const cancelRegistrationHandler = asyncHandler(async (req, res) => {
  const db = getDb()
  const existing = db
    .prepare('SELECT * FROM event_registrations WHERE event_id = ? AND student_id = ?')
    .get(req.params.id, req.user.id)

  if (!existing) {
    return res.json({ message: 'Registration cancelled.' })
  }

  const event = db.prepare('SELECT name, department_id FROM events WHERE id = ?').get(req.params.id)
  const d = today()
  const now = nowIso()

  const tx = db.transaction(() => {
    db.prepare('DELETE FROM event_registrations WHERE event_id = ? AND student_id = ?').run(req.params.id, req.user.id)

    db.prepare(`
      INSERT INTO notifications (
        id, title, message, notification_type, related_entity_type, related_entity_id,
        target_type, target_department_id, target_year, target_section, target_role, target_user_id,
        announcement_id, date, created_at
      ) VALUES (?, 'Registration cancelled', ?, 'event_registration', 'event', ?, 'user', NULL, NULL, NULL, NULL, ?, NULL, ?, ?)
    `).run(uid('n'), `Your registration for ${event?.name || 'the event'} has been cancelled.`, req.params.id, req.user.id, d, now)

    recordAudit(db, {
      actor: req.user,
      action: 'CANCEL_REGISTRATION',
      entityType: 'event_registration',
      entityId: existing.id,
      departmentId: event?.department_id || req.user.departmentId,
      summary: `${req.user.name} cancelled registration for "${event?.name || req.params.id}"`,
      ipAddress: req.ip,
    })
  })
  tx()

  res.json({ message: 'Registration cancelled.' })
})

router.post('/:id/registrations', authorizeRoles('student'), registerForEventHandler)
router.post('/:id/register', authorizeRoles('student'), registerForEventHandler)
router.delete('/:id/registrations', authorizeRoles('student'), cancelRegistrationHandler)
router.delete('/:id/register', authorizeRoles('student'), cancelRegistrationHandler)

module.exports = router
