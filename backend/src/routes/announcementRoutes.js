const express = require('express')
const { z } = require('zod')
const { getDb } = require('../db/connection')
const { authenticate, authorizeRoles } = require('../middleware/auth')
const { validateBody } = require('../middleware/validate')
const { assertDepartmentExists } = require('../services/peopleService')
const { AppError, asyncHandler } = require('../utils/errors')
const { serializeAnnouncement } = require('../utils/serializers')
const { matchesTarget } = require('../utils/access')
const { uid } = require('../utils/ids')
const { today, nowIso } = require('../utils/dates')
const { recordAudit } = require('../utils/audit')

const router = express.Router()

const targetSchema = z.object({
  type: z.enum(['college', 'department', 'year', 'section', 'role']),
  departmentId: z.string().trim().optional().default(''),
  year: z.string().trim().optional().default(''),
  section: z.string().trim().optional().default(''),
  role: z.string().trim().optional().default(''),
})

const announcementSchema = z.object({
  title: z.string().trim().min(1, 'Title is required.').max(200),
  description: z.string().trim().min(1, 'Description is required.').max(4000),
  important: z.boolean().optional().default(false),
  departmentId: z.string().trim().optional().default(''),
  expiryDate: z
    .string()
    .trim()
    .refine((v) => !v || /^\d{4}-\d{2}-\d{2}$/.test(v), 'Use YYYY-MM-DD format for expiry date.')
    .optional()
    .default(''),
  status: z.enum(['active', 'archived']).optional().default('active'),
  target: targetSchema,
})

function validateAndNormalizeAnnouncement(reqBody, actor, db) {
  const { target } = reqBody
  const isAdmin = actor.role === 'admin'

  if (!isAdmin) {
    if (!actor.departmentId) {
      throw new AppError(403, 'You must be assigned to a department to publish announcements.')
    }
    if (target.type === 'college') {
      throw new AppError(403, 'Only administrators can publish college-wide announcements.')
    }
    if (target.type === 'role' && target.role === 'hod') {
      throw new AppError(403, 'Only administrators can target HODs.')
    }
    if (reqBody.departmentId && reqBody.departmentId !== actor.departmentId) {
      throw new AppError(403, 'You can only publish announcements for your own department.')
    }
    if (target.departmentId && target.departmentId !== actor.departmentId) {
      throw new AppError(403, 'You can only target your own department.')
    }
  }

  const departmentId = isAdmin
    ? target.type === 'college'
      ? null
      : reqBody.departmentId || target.departmentId || null
    : actor.departmentId

  const targetDepartmentId = isAdmin
    ? target.type === 'college'
      ? null
      : target.departmentId || departmentId || null
    : actor.departmentId

  if (target.type === 'department' && !targetDepartmentId) {
    throw new AppError(400, 'Please choose a target department.')
  }
  if ((target.type === 'year' || target.type === 'section') && !['1', '2', '3', '4'].includes(target.year)) {
    throw new AppError(400, 'Please choose a valid year.')
  }
  if (target.type === 'section' && !['A', 'B', 'C'].includes(target.section)) {
    throw new AppError(400, 'Please choose a valid section.')
  }
  if (target.type === 'role' && !['student', 'teacher', 'hod'].includes(target.role)) {
    throw new AppError(400, 'Please choose a valid target role.')
  }

  if (departmentId) assertDepartmentExists(db, departmentId)
  if (targetDepartmentId) assertDepartmentExists(db, targetDepartmentId)

  return {
    title: reqBody.title,
    description: reqBody.description,
    important: reqBody.important ? 1 : 0,
    departmentId,
    expiryDate: reqBody.expiryDate || '',
    status: reqBody.status || 'active',
    targetType: target.type,
    targetDepartmentId,
    targetYear: target.type === 'year' || target.type === 'section' ? target.year : null,
    targetSection: target.type === 'section' ? target.section : null,
    targetRole: target.type === 'role' ? target.role : null,
  }
}

function canManageAnnouncement(actor, row) {
  if (actor.role === 'admin') return true
  if (actor.role === 'hod') return Boolean(actor.departmentId && row.department_id === actor.departmentId)
  if (actor.role === 'teacher') return row.author_id === actor.id
  return false
}

router.use(authenticate)

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const db = getDb()
    const d = today()
    const rows = db.prepare('SELECT * FROM announcements ORDER BY date DESC, created_at DESC').all()
    const visible = rows
      .filter((row) => {
        const a = serializeAnnouncement(row)
        if (req.user.role === 'admin') return true
        if (canManageAnnouncement(req.user, row)) return true
        const notExpired = a.status !== 'archived' && (!a.expiryDate || a.expiryDate >= d)
        return notExpired && (a.authorId === req.user.id || matchesTarget(a.target, req.user))
      })
      .map(serializeAnnouncement)
    res.json(visible)
  }),
)

router.get(
  '/my-feed',
  asyncHandler(async (req, res) => {
    const db = getDb()
    const d = today()
    const rows = db.prepare('SELECT * FROM announcements ORDER BY date DESC, created_at DESC').all()
    const feed = rows
      .map(serializeAnnouncement)
      .filter((a) => {
        const active = a.status !== 'archived' && (!a.expiryDate || a.expiryDate >= d)
        if (!active) return false
        return req.user.role === 'admin' || a.authorId === req.user.id || matchesTarget(a.target, req.user)
      })
    res.json(feed)
  }),
)

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const db = getDb()
    const row = db.prepare('SELECT * FROM announcements WHERE id = ?').get(req.params.id)
    if (!row) throw new AppError(404, 'Announcement not found.')

    const item = serializeAnnouncement(row)
    const allowed =
      req.user.role === 'admin' ||
      item.authorId === req.user.id ||
      matchesTarget(item.target, req.user) ||
      canManageAnnouncement(req.user, row)

    if (!allowed) throw new AppError(403, 'Access denied.')
    res.json(item)
  }),
)

router.post(
  '/',
  authorizeRoles('admin', 'hod', 'teacher'),
  validateBody(announcementSchema),
  asyncHandler(async (req, res) => {
    const db = getDb()
    const norm = validateAndNormalizeAnnouncement(req.body, req.user, db)
    const id = uid('an')
    const notifId = uid('n')
    const d = today()
    const now = nowIso()

    const tx = db.transaction(() => {
      db.prepare(`
        INSERT INTO announcements (
          id, title, description, author_id, author_name, creator_role, department_id,
          target_type, target_department_id, target_year, target_section, target_role,
          important, date, expiry_date, status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        norm.title,
        norm.description,
        req.user.id,
        req.user.name,
        req.user.role,
        norm.departmentId,
        norm.targetType,
        norm.targetDepartmentId,
        norm.targetYear,
        norm.targetSection,
        norm.targetRole,
        norm.important,
        d,
        norm.expiryDate,
        norm.status,
        now,
        now,
      )

      db.prepare(`
        INSERT INTO notifications (
          id, title, message, notification_type, related_entity_type, related_entity_id,
          target_type, target_department_id, target_year, target_section, target_role, target_user_id,
          announcement_id, date, created_at
        ) VALUES (?, 'New announcement', ?, 'announcement', 'announcement', ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?)
      `).run(
        notifId,
        norm.title,
        id,
        norm.targetType,
        norm.targetDepartmentId,
        norm.targetYear,
        norm.targetSection,
        norm.targetRole,
        id,
        d,
        now,
      )

      db.prepare('INSERT OR IGNORE INTO notification_reads (notification_id, user_id, read_at) VALUES (?, ?, ?)').run(
        notifId,
        req.user.id,
        now,
      )

      recordAudit(db, {
        actor: req.user,
        action: 'CREATE',
        entityType: 'announcement',
        entityId: id,
        departmentId: norm.departmentId,
        summary: `${req.user.name} added "${norm.title}"`,
        ipAddress: req.ip,
      })
    })
    tx()

    const created = db.prepare('SELECT * FROM announcements WHERE id = ?').get(id)
    res.status(201).json(serializeAnnouncement(created))
  }),
)

router.put(
  '/:id',
  authorizeRoles('admin', 'hod', 'teacher'),
  validateBody(announcementSchema),
  asyncHandler(async (req, res) => {
    const db = getDb()
    const existing = db.prepare('SELECT * FROM announcements WHERE id = ?').get(req.params.id)
    if (!existing) throw new AppError(404, 'Announcement not found.')

    if (!canManageAnnouncement(req.user, existing)) {
      throw new AppError(403, 'You do not have permission to edit this announcement.')
    }

    const norm = validateAndNormalizeAnnouncement(req.body, req.user, db)
    const now = nowIso()

    const tx = db.transaction(() => {
      db.prepare(`
        UPDATE announcements
        SET title = ?, description = ?, department_id = ?,
            target_type = ?, target_department_id = ?, target_year = ?, target_section = ?, target_role = ?,
            important = ?, expiry_date = ?, status = ?, updated_at = ?
        WHERE id = ?
      `).run(
        norm.title,
        norm.description,
        norm.departmentId,
        norm.targetType,
        norm.targetDepartmentId,
        norm.targetYear,
        norm.targetSection,
        norm.targetRole,
        norm.important,
        norm.expiryDate,
        norm.status,
        now,
        req.params.id,
      )

      db.prepare(`
        UPDATE notifications
        SET message = ?, target_type = ?, target_department_id = ?, target_year = ?, target_section = ?, target_role = ?
        WHERE announcement_id = ?
      `).run(
        norm.title,
        norm.targetType,
        norm.targetDepartmentId,
        norm.targetYear,
        norm.targetSection,
        norm.targetRole,
        req.params.id,
      )

      recordAudit(db, {
        actor: req.user,
        action: 'UPDATE',
        entityType: 'announcement',
        entityId: req.params.id,
        departmentId: norm.departmentId,
        summary: `${req.user.name} updated "${norm.title}"`,
        ipAddress: req.ip,
      })
    })
    tx()

    const updated = db.prepare('SELECT * FROM announcements WHERE id = ?').get(req.params.id)
    res.json(serializeAnnouncement(updated))
  }),
)

router.delete(
  '/:id',
  authorizeRoles('admin', 'hod', 'teacher'),
  asyncHandler(async (req, res) => {
    const db = getDb()
    const existing = db.prepare('SELECT * FROM announcements WHERE id = ?').get(req.params.id)
    if (!existing) throw new AppError(404, 'Announcement not found.')

    if (!canManageAnnouncement(req.user, existing)) {
      throw new AppError(403, 'You do not have permission to delete this announcement.')
    }

    const tx = db.transaction(() => {
      db.prepare('DELETE FROM announcements WHERE id = ?').run(req.params.id)
      recordAudit(db, {
        actor: req.user,
        action: 'DELETE',
        entityType: 'announcement',
        entityId: req.params.id,
        departmentId: existing.department_id,
        summary: `${req.user.name} deleted "${existing.title}"`,
        ipAddress: req.ip,
      })
    })
    tx()

    res.json({ message: 'Announcement deleted.' })
  }),
)

module.exports = router
