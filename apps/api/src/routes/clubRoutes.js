const express = require('express')
const { z } = require('zod')
const { getDb } = require('../db/connection')
const { authenticate, authorizeRoles, assertDepartmentAccess } = require('../middleware/auth')
const { validateBody } = require('../middleware/validate')
const { assertDepartmentExists } = require('../services/peopleService')
const { AppError, asyncHandler } = require('../utils/errors')
const { serializeClub, serializeClubMember } = require('../utils/serializers')
const { uid } = require('../utils/ids')
const { today, nowIso } = require('../utils/dates')
const { recordAudit } = require('../utils/audit')

const router = express.Router()

const clubSchema = z.object({
  name: z.string().trim().min(1, 'Club name is required.').max(120),
  coordinator: z.string().trim().min(1, 'Coordinator is required.').max(120),
  departmentId: z.string().trim().optional().default(''),
  category: z.string().trim().max(80).optional().default(''),
  activityDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD format for activity date.'),
  activityTitle: z.string().trim().min(1, 'Next activity is required.').max(200),
  description: z.string().trim().min(1, 'Description is required.').max(2000),
  status: z.enum(['active', 'inactive']).optional().default('active'),
})

router.use(authenticate)

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const db = getDb()
    let rows
    if (req.user.role === 'admin') {
      rows = db.prepare('SELECT * FROM clubs ORDER BY activity_date ASC, name ASC').all()
    } else if (req.user.role === 'hod' || req.user.role === 'teacher') {
      rows = req.user.departmentId
        ? db.prepare('SELECT * FROM clubs WHERE department_id = ? ORDER BY activity_date ASC, name ASC').all(req.user.departmentId)
        : []
    } else {
      rows = db
        .prepare("SELECT * FROM clubs WHERE status = 'active' AND (department_id IS NULL OR department_id = ?) ORDER BY activity_date ASC, name ASC")
        .all(req.user.departmentId || '')
    }
    res.json(rows.map(serializeClub))
  }),
)

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const db = getDb()
    const row = db.prepare('SELECT * FROM clubs WHERE id = ?').get(req.params.id)
    if (!row) throw new AppError(404, 'Club not found.')

    if (req.user.role !== 'admin' && row.department_id && row.department_id !== req.user.departmentId) {
      throw new AppError(403, 'Access denied.')
    }
    res.json(serializeClub(row))
  }),
)

router.post(
  '/',
  authorizeRoles('admin', 'hod'),
  validateBody(clubSchema),
  asyncHandler(async (req, res) => {
    const data = req.body
    const db = getDb()

    const departmentId = req.user.role === 'admin' ? data.departmentId || null : req.user.departmentId
    if (req.user.role !== 'admin') {
      if (!departmentId) throw new AppError(403, 'You are not assigned to any department.')
      if (data.departmentId && data.departmentId !== req.user.departmentId) {
        throw new AppError(403, 'You can only create clubs for your own department.')
      }
    }
    if (departmentId) assertDepartmentExists(db, departmentId)

    const id = uid('c')
    const now = nowIso()

    const tx = db.transaction(() => {
      db.prepare(`
        INSERT INTO clubs (id, name, department_id, category, coordinator, description, activity_title, activity_date, status, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        data.name,
        departmentId,
        data.category,
        data.coordinator,
        data.description,
        data.activityTitle,
        data.activityDate,
        data.status,
        now,
        now,
      )

      recordAudit(db, {
        actor: req.user,
        action: 'CREATE',
        entityType: 'club',
        entityId: id,
        departmentId,
        summary: `${req.user.name} added "${data.name}"`,
        ipAddress: req.ip,
      })
    })
    tx()

    const created = db.prepare('SELECT * FROM clubs WHERE id = ?').get(id)
    res.status(201).json(serializeClub(created))
  }),
)

router.put(
  '/:id',
  authorizeRoles('admin', 'hod'),
  validateBody(clubSchema),
  asyncHandler(async (req, res) => {
    const data = req.body
    const db = getDb()
    const existing = db.prepare('SELECT * FROM clubs WHERE id = ?').get(req.params.id)
    if (!existing) throw new AppError(404, 'Club not found.')

    assertDepartmentAccess(req.user, existing.department_id)

    const departmentId = req.user.role === 'admin' ? data.departmentId || null : req.user.departmentId
    if (req.user.role !== 'admin' && data.departmentId && data.departmentId !== req.user.departmentId) {
      throw new AppError(403, 'You cannot move a club to another department.')
    }
    if (departmentId) assertDepartmentExists(db, departmentId)

    const now = nowIso()
    const tx = db.transaction(() => {
      db.prepare(`
        UPDATE clubs
        SET name = ?, department_id = ?, category = ?, coordinator = ?, description = ?, activity_title = ?, activity_date = ?, status = ?, updated_at = ?
        WHERE id = ?
      `).run(
        data.name,
        departmentId,
        data.category,
        data.coordinator,
        data.description,
        data.activityTitle,
        data.activityDate,
        data.status,
        now,
        req.params.id,
      )

      recordAudit(db, {
        actor: req.user,
        action: 'UPDATE',
        entityType: 'club',
        entityId: req.params.id,
        departmentId,
        summary: `${req.user.name} updated "${data.name}"`,
        ipAddress: req.ip,
      })
    })
    tx()

    const updated = db.prepare('SELECT * FROM clubs WHERE id = ?').get(req.params.id)
    res.json(serializeClub(updated))
  }),
)

router.delete(
  '/:id',
  authorizeRoles('admin', 'hod'),
  asyncHandler(async (req, res) => {
    const db = getDb()
    const existing = db.prepare('SELECT * FROM clubs WHERE id = ?').get(req.params.id)
    if (!existing) throw new AppError(404, 'Club not found.')

    assertDepartmentAccess(req.user, existing.department_id)

    const tx = db.transaction(() => {
      db.prepare('DELETE FROM clubs WHERE id = ?').run(req.params.id)
      recordAudit(db, {
        actor: req.user,
        action: 'DELETE',
        entityType: 'club',
        entityId: req.params.id,
        departmentId: existing.department_id,
        summary: `${req.user.name} deleted "${existing.name}"`,
        ipAddress: req.ip,
      })
    })
    tx()

    res.json({ message: 'Club deleted.' })
  }),
)

router.get(
  '/:id/members',
  asyncHandler(async (req, res) => {
    const db = getDb()
    const club = db.prepare('SELECT * FROM clubs WHERE id = ?').get(req.params.id)
    if (!club) throw new AppError(404, 'Club not found.')

    if (req.user.role === 'hod' || req.user.role === 'teacher') {
      if (club.department_id && club.department_id !== req.user.departmentId) {
        throw new AppError(403, 'Access denied.')
      }
    } else if (req.user.role === 'student') {
      if (club.department_id && club.department_id !== req.user.departmentId) {
        throw new AppError(403, 'Access denied.')
      }
    }

    const rows = db
      .prepare(`
        SELECT cm.*, u.name AS user_name, u.login_id, u.department_id
        FROM club_members cm
        JOIN users u ON u.id = cm.user_id
        WHERE cm.club_id = ?
        ORDER BY cm.joined_at DESC, u.name ASC
      `)
      .all(req.params.id)

    if (req.user.role === 'student') {
      return res.json(
        rows.map((r) => ({
          id: r.id,
          clubId: r.club_id,
          userId: r.user_id === req.user.id ? r.user_id : 'member',
          role: r.role,
          joinedAt: r.joined_at,
          ...(r.user_id === req.user.id ? { name: r.user_name, loginId: r.login_id } : {}),
        })),
      )
    }

    res.json(rows.map(serializeClubMember))
  }),
)

router.post(
  '/:id/join',
  authorizeRoles('student'),
  asyncHandler(async (req, res) => {
    const db = getDb()
    const club = db.prepare('SELECT * FROM clubs WHERE id = ?').get(req.params.id)
    if (!club || club.status === 'inactive') throw new AppError(404, 'Club not found or inactive.')

    if (club.department_id && club.department_id !== req.user.departmentId) {
      throw new AppError(403, 'This club belongs to another department.')
    }

    const existing = db.prepare('SELECT * FROM club_members WHERE club_id = ? AND user_id = ?').get(req.params.id, req.user.id)
    if (existing) {
      throw new AppError(409, 'You are already a member of this club.')
    }

    const id = uid('cm')
    const d = today()
    const now = nowIso()

    const tx = db.transaction(() => {
      db.prepare('INSERT INTO club_members (id, club_id, user_id, role, joined_at) VALUES (?, ?, ?, ?, ?)').run(
        id,
        req.params.id,
        req.user.id,
        'member',
        d,
      )

      db.prepare(`
        INSERT INTO notifications (
          id, title, message, notification_type, related_entity_type, related_entity_id,
          target_type, target_department_id, target_year, target_section, target_role, target_user_id,
          announcement_id, date, created_at
        ) VALUES (?, 'Club membership confirmed', ?, 'club', 'club', ?, 'user', NULL, NULL, NULL, NULL, ?, NULL, ?, ?)
      `).run(uid('n'), `You have joined ${club.name}.`, club.id, req.user.id, d, now)

      recordAudit(db, {
        actor: req.user,
        action: 'JOIN_CLUB',
        entityType: 'club',
        entityId: club.id,
        departmentId: club.department_id || req.user.departmentId,
        summary: `${req.user.name} joined "${club.name}"`,
        ipAddress: req.ip,
      })
    })
    tx()

    const created = db.prepare('SELECT * FROM club_members WHERE id = ?').get(id)
    res.status(201).json(serializeClubMember(created))
  }),
)

router.post(
  '/:id/leave',
  authorizeRoles('student'),
  asyncHandler(async (req, res) => {
    const db = getDb()
    const club = db.prepare('SELECT * FROM clubs WHERE id = ?').get(req.params.id)
    if (!club) throw new AppError(404, 'Club not found.')

    const existing = db.prepare('SELECT * FROM club_members WHERE club_id = ? AND user_id = ?').get(req.params.id, req.user.id)
    if (!existing) {
      throw new AppError(404, 'You are not a member of this club.')
    }

    const tx = db.transaction(() => {
      db.prepare('DELETE FROM club_members WHERE id = ?').run(existing.id)
      recordAudit(db, {
        actor: req.user,
        action: 'LEAVE_CLUB',
        entityType: 'club',
        entityId: club.id,
        departmentId: club.department_id || req.user.departmentId,
        summary: `${req.user.name} left "${club.name}"`,
        ipAddress: req.ip,
      })
    })
    tx()

    res.json({ message: 'Left club successfully.' })
  }),
)

module.exports = router
