const express = require('express')
const { z } = require('zod')
const { getDb } = require('../db/connection')
const { authenticate } = require('../middleware/auth')
const { validateBody } = require('../middleware/validate')
const { AppError, asyncHandler } = require('../utils/errors')
const { serializeNotification } = require('../utils/serializers')
const { matchesTarget } = require('../utils/access')
const { nowIso } = require('../utils/dates')

const router = express.Router()

const markReadSchema = z.object({
  id: z.string().trim().optional(),
})

function isNotificationForUser(notification, user) {
  return matchesTarget(notification.target, user) || (user.role === 'admin' && notification.target.type === 'college')
}

function getNotificationsForUser(db, user) {
  const rows = db.prepare('SELECT * FROM notifications ORDER BY date DESC, created_at DESC').all()
  const readIds = new Set(
    db.prepare('SELECT notification_id FROM notification_reads WHERE user_id = ?').all(user.id).map((r) => r.notification_id),
  )
  const deletedIds = new Set(
    db.prepare('SELECT notification_id FROM notification_deletions WHERE user_id = ?').all(user.id).map((r) => r.notification_id),
  )

  return rows
    .filter((r) => !deletedIds.has(r.id))
    .map((r) => serializeNotification(r, readIds.has(r.id) ? [user.id] : []))
    .filter((n) => isNotificationForUser(n, user))
}

function markSingleNotificationRead(db, user, notificationId) {
  const row = db.prepare('SELECT * FROM notifications WHERE id = ?').get(notificationId)
  if (!row) throw new AppError(404, 'Notification not found.')
  const serialized = serializeNotification(row)
  if (!isNotificationForUser(serialized, user)) {
    throw new AppError(403, 'Access denied.')
  }
  db.prepare('INSERT OR IGNORE INTO notification_reads (notification_id, user_id, read_at) VALUES (?, ?, ?)').run(
    notificationId,
    user.id,
    nowIso(),
  )
}

function markAllNotificationsRead(db, user) {
  const now = nowIso()
  const items = getNotificationsForUser(db, user)
  const insert = db.prepare('INSERT OR IGNORE INTO notification_reads (notification_id, user_id, read_at) VALUES (?, ?, ?)')
  const tx = db.transaction(() => {
    for (const item of items) {
      insert.run(item.id, user.id, now)
    }
  })
  tx()
}

router.use(authenticate)

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const db = getDb()
    res.json(getNotificationsForUser(db, req.user))
  }),
)

router.get(
  '/unread-count',
  asyncHandler(async (req, res) => {
    const db = getDb()
    const items = getNotificationsForUser(db, req.user)
    const count = items.filter((n) => !n.readBy.includes(req.user.id)).length
    res.json({ count })
  }),
)

router.post(
  '/read',
  validateBody(markReadSchema),
  asyncHandler(async (req, res) => {
    const db = getDb()
    if (req.body.id) {
      markSingleNotificationRead(db, req.user, req.body.id)
    } else {
      markAllNotificationsRead(db, req.user)
    }
    res.json({ message: 'Notifications marked as read.' })
  }),
)

router.put(
  '/read-all',
  asyncHandler(async (req, res) => {
    const db = getDb()
    markAllNotificationsRead(db, req.user)
    res.json({ message: 'All notifications marked as read.' })
  }),
)

router.put(
  '/:id/read',
  asyncHandler(async (req, res) => {
    const db = getDb()
    markSingleNotificationRead(db, req.user, req.params.id)
    res.json({ message: 'Notification marked as read.' })
  }),
)

router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const db = getDb()
    const row = db.prepare('SELECT * FROM notifications WHERE id = ?').get(req.params.id)
    if (!row) throw new AppError(404, 'Notification not found.')

    const serialized = serializeNotification(row)
    if (!isNotificationForUser(serialized, req.user)) {
      throw new AppError(403, 'Access denied.')
    }

    if (row.target_user_id && row.target_user_id === req.user.id) {
      db.prepare('DELETE FROM notifications WHERE id = ?').run(req.params.id)
    } else {
      db.prepare('INSERT OR IGNORE INTO notification_deletions (notification_id, user_id, deleted_at) VALUES (?, ?, ?)').run(
        req.params.id,
        req.user.id,
        nowIso(),
      )
    }

    res.json({ message: 'Notification removed.' })
  }),
)

module.exports = { router, getNotificationsForUser }
