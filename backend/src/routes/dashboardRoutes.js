const express = require('express')
const { getDb } = require('../db/connection')
const { authenticate, authorizeRoles } = require('../middleware/auth')
const { asyncHandler } = require('../utils/errors')
const { matchesTarget } = require('../utils/access')
const { today } = require('../utils/dates')
const { getNotificationsForUser } = require('./notificationRoutes')
const {
  serializeDepartment,
  serializeClass,
  serializeStudent,
  serializeTeacher,
  serializeHod,
  serializeAdmin,
  serializeAnnouncement,
  serializeClub,
  serializeClubMember,
  serializeEvent,
  serializeRegistration,
  serializeActivity,
} = require('../utils/serializers')

const router = express.Router()

router.use(authenticate)

router.get(
  '/bootstrap',
  asyncHandler(async (req, res) => {
    const db = getDb()
    const user = req.user
    const deptId = user.departmentId || ''

    const departments = db.prepare('SELECT * FROM departments ORDER BY code ASC').all().map(serializeDepartment)

    let students = []
    if (user.role === 'admin') {
      students = db
        .prepare("SELECT u.*, s.register_no, s.year, s.section, s.class_id FROM users u JOIN students s ON s.user_id = u.id WHERE u.role = 'student' ORDER BY u.created_at DESC, u.name ASC")
        .all()
        .map(serializeStudent)
    } else if (user.role === 'hod' || user.role === 'teacher') {
      students = deptId
        ? db
            .prepare("SELECT u.*, s.register_no, s.year, s.section, s.class_id FROM users u JOIN students s ON s.user_id = u.id WHERE u.role = 'student' AND u.department_id = ? ORDER BY u.created_at DESC, u.name ASC")
            .all(deptId)
            .map(serializeStudent)
        : []
    } else {
      const own = db
        .prepare("SELECT u.*, s.register_no, s.year, s.section, s.class_id FROM users u JOIN students s ON s.user_id = u.id WHERE u.id = ?")
        .get(user.id)
      students = own ? [serializeStudent(own)] : []
    }

    let classes = []
    const baseClassSql = `
      SELECT c.*,
             adv.name AS advisor_name, adv.login_id AS advisor_employee_id,
             coadv.name AS co_advisor_name, coadv.login_id AS co_advisor_employee_id
      FROM classes c
      LEFT JOIN users adv ON adv.id = c.advisor_id
      LEFT JOIN users coadv ON coadv.id = c.co_advisor_id
    `
    if (user.role === 'admin') {
      classes = db.prepare(`${baseClassSql} WHERE c.status = 'active' ORDER BY c.year ASC, c.section ASC`).all().map(serializeClass)
    } else if (user.role === 'hod' && deptId) {
      classes = db.prepare(`${baseClassSql} WHERE c.status = 'active' AND c.department_id = ? ORDER BY c.year ASC, c.section ASC`).all(deptId).map(serializeClass)
    } else if (user.role === 'teacher') {
      classes = db.prepare(`${baseClassSql} WHERE c.status = 'active' AND (c.advisor_id = ? OR c.co_advisor_id = ?) ORDER BY c.year ASC, c.section ASC`).all(user.id, user.id).map(serializeClass)
    } else if (user.role === 'student' && students[0]) {
      const s0 = students[0]
      classes = s0.classId
        ? db.prepare(`${baseClassSql} WHERE c.id = ?`).all(s0.classId).map(serializeClass)
        : db.prepare(`${baseClassSql} WHERE c.status = 'active' AND c.department_id = ? AND c.year = ? AND c.section = ?`).all(deptId, s0.year, s0.section).map(serializeClass)
    }

    let teachers = []
    if (user.role === 'admin') {
      teachers = db
        .prepare("SELECT u.*, t.employee_id FROM users u JOIN teachers t ON t.user_id = u.id WHERE u.role = 'teacher' ORDER BY u.created_at DESC, u.name ASC")
        .all()
        .map(serializeTeacher)
    } else if (user.role === 'hod') {
      teachers = deptId
        ? db
            .prepare("SELECT u.*, t.employee_id FROM users u JOIN teachers t ON t.user_id = u.id WHERE u.role = 'teacher' AND u.department_id = ? ORDER BY u.created_at DESC, u.name ASC")
            .all(deptId)
            .map(serializeTeacher)
        : []
    } else if (user.role === 'teacher') {
      const own = db
        .prepare("SELECT u.*, t.employee_id FROM users u JOIN teachers t ON t.user_id = u.id WHERE u.id = ?")
        .get(user.id)
      teachers = own ? [serializeTeacher(own)] : []
    }

    let hods = []
    if (user.role === 'admin') {
      hods = db.prepare("SELECT * FROM users WHERE role = 'hod' ORDER BY created_at DESC, name ASC").all().map(serializeHod)
    } else if (user.role === 'hod') {
      const own = db.prepare("SELECT * FROM users WHERE role = 'hod' AND id = ?").get(user.id)
      hods = own ? [serializeHod(own)] : []
    }

    const admins =
      user.role === 'admin'
        ? db.prepare("SELECT * FROM users WHERE role = 'admin' ORDER BY name ASC").all().map(serializeAdmin)
        : []

    const d = today()
    const allAnnouncements = db.prepare('SELECT * FROM announcements ORDER BY date DESC, created_at DESC').all().map(serializeAnnouncement)
    const announcements = allAnnouncements.filter((a) => {
      if (user.role === 'admin') return true
      if (user.role === 'hod' && deptId && a.departmentId === deptId) return true
      if (a.authorId === user.id) return true
      const active = a.status !== 'archived' && (!a.expiryDate || a.expiryDate >= d)
      return active && matchesTarget(a.target, user)
    })

    let clubs = []
    if (user.role === 'admin') {
      clubs = db.prepare('SELECT * FROM clubs ORDER BY activity_date ASC, name ASC').all().map(serializeClub)
    } else if (user.role === 'hod' || user.role === 'teacher') {
      clubs = deptId ? db.prepare('SELECT * FROM clubs WHERE department_id = ? ORDER BY activity_date ASC, name ASC').all(deptId).map(serializeClub) : []
    } else {
      clubs = db
        .prepare("SELECT * FROM clubs WHERE status = 'active' AND (department_id IS NULL OR department_id = ?) ORDER BY activity_date ASC, name ASC")
        .all(deptId)
        .map(serializeClub)
    }

    let clubMembers = []
    if (user.role === 'admin') {
      clubMembers = db.prepare('SELECT * FROM club_members').all().map(serializeClubMember)
    } else if ((user.role === 'hod' || user.role === 'teacher') && deptId) {
      clubMembers = db
        .prepare('SELECT cm.* FROM club_members cm JOIN clubs c ON c.id = cm.club_id WHERE c.department_id = ?')
        .all(deptId)
        .map(serializeClubMember)
    } else if (user.role === 'student') {
      const visibleClubIds = new Set(clubs.map((c) => c.id))
      clubMembers = db
        .prepare('SELECT * FROM club_members')
        .all()
        .filter((m) => visibleClubIds.has(m.club_id))
        .map((m) => ({
          id: m.id,
          clubId: m.club_id,
          userId: m.user_id === user.id ? m.user_id : 'member',
          role: m.role,
          joinedAt: m.joined_at,
        }))
    }

    let events = []
    if (user.role === 'admin') {
      events = db.prepare('SELECT * FROM events ORDER BY date DESC, time ASC').all().map(serializeEvent)
    } else if (user.role === 'hod' || user.role === 'teacher') {
      events = deptId ? db.prepare('SELECT * FROM events WHERE department_id = ? ORDER BY date DESC, time ASC').all(deptId).map(serializeEvent) : []
    } else {
      events = db
        .prepare('SELECT * FROM events WHERE department_id IS NULL OR department_id = ? ORDER BY date ASC, time ASC')
        .all(deptId)
        .map(serializeEvent)
    }

    let registrations = []
    if (user.role === 'admin') {
      registrations = db.prepare('SELECT * FROM event_registrations').all().map(serializeRegistration)
    } else if (user.role === 'hod' && deptId) {
      registrations = db
        .prepare('SELECT er.* FROM event_registrations er JOIN events e ON e.id = er.event_id WHERE e.department_id = ?')
        .all(deptId)
        .map(serializeRegistration)
    } else if (user.role === 'student') {
      const visibleEventIds = new Set(events.map((e) => e.id))
      registrations = db
        .prepare('SELECT * FROM event_registrations')
        .all()
        .filter((r) => visibleEventIds.has(r.event_id))
        .map((r) => ({
          id: r.id,
          eventId: r.event_id,
          studentId: r.student_id === user.id ? r.student_id : 'other',
          date: r.date,
        }))
    }

    const notifications = getNotificationsForUser(db, user)

    let activities = []
    if (user.role === 'admin') {
      activities = db.prepare('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 50').all().map(serializeActivity)
    } else if ((user.role === 'hod' || user.role === 'teacher') && deptId) {
      activities = db
        .prepare('SELECT * FROM audit_logs WHERE department_id = ? ORDER BY created_at DESC LIMIT 50')
        .all(deptId)
        .map(serializeActivity)
    }

    res.json({
      departments,
      classes,
      students,
      teachers,
      hods,
      admins,
      announcements,
      clubs,
      clubMembers,
      events,
      registrations,
      notifications,
      activities,
    })
  }),
)

router.get(
  '/dashboard/stats',
  asyncHandler(async (req, res) => {
    const db = getDb()
    const user = req.user
    const d = today()
    const unreadNotifications = getNotificationsForUser(db, user).filter((n) => !n.readBy.includes(user.id)).length

    if (user.role === 'admin') {
      return res.json({
        role: 'admin',
        totalStudents: db.prepare("SELECT COUNT(*) AS c FROM users WHERE role = 'student'").get().c,
        totalTeachers: db.prepare("SELECT COUNT(*) AS c FROM users WHERE role = 'teacher'").get().c,
        totalHods: db.prepare("SELECT COUNT(*) AS c FROM users WHERE role = 'hod'").get().c,
        totalDepartments: db.prepare('SELECT COUNT(*) AS c FROM departments').get().c,
        totalAnnouncements: db.prepare('SELECT COUNT(*) AS c FROM announcements').get().c,
        totalEvents: db.prepare('SELECT COUNT(*) AS c FROM events').get().c,
        totalClubs: db.prepare('SELECT COUNT(*) AS c FROM clubs').get().c,
        totalRegistrations: db.prepare('SELECT COUNT(*) AS c FROM event_registrations').get().c,
        activeUsers: db.prepare('SELECT COUNT(*) AS c FROM users WHERE active = 1').get().c,
        unreadNotifications,
      })
    }

    if (user.role === 'hod') {
      const deptId = user.departmentId || ''
      return res.json({
        role: 'hod',
        departmentId: deptId,
        totalStudents: db.prepare("SELECT COUNT(*) AS c FROM users WHERE role = 'student' AND department_id = ?").get(deptId).c,
        totalTeachers: db.prepare("SELECT COUNT(*) AS c FROM users WHERE role = 'teacher' AND department_id = ?").get(deptId).c,
        totalAnnouncements: db.prepare('SELECT COUNT(*) AS c FROM announcements WHERE department_id = ?').get(deptId).c,
        totalClubs: db.prepare('SELECT COUNT(*) AS c FROM clubs WHERE department_id = ?').get(deptId).c,
        upcomingEvents: db.prepare("SELECT COUNT(*) AS c FROM events WHERE department_id = ? AND status != 'cancelled' AND date >= ?").get(deptId, d).c,
        unreadNotifications,
      })
    }

    if (user.role === 'teacher') {
      const deptId = user.departmentId || ''
      const visibleAnnouncements = db
        .prepare('SELECT * FROM announcements')
        .all()
        .map(serializeAnnouncement)
        .filter((a) => a.authorId === user.id || matchesTarget(a.target, user)).length
      return res.json({
        role: 'teacher',
        departmentId: deptId,
        totalStudents: db.prepare("SELECT COUNT(*) AS c FROM users WHERE role = 'student' AND department_id = ?").get(deptId).c,
        visibleAnnouncements,
        myAnnouncements: db.prepare('SELECT COUNT(*) AS c FROM announcements WHERE author_id = ?').get(user.id).c,
        unreadNotifications,
      })
    }

    const deptId = user.departmentId || ''
    const visibleAnnouncements = db
      .prepare('SELECT * FROM announcements')
      .all()
      .map(serializeAnnouncement)
      .filter((a) => matchesTarget(a.target, user)).length

    return res.json({
      role: 'student',
      departmentId: deptId,
      visibleAnnouncements,
      upcomingEvents: db
        .prepare("SELECT COUNT(*) AS c FROM events WHERE (department_id IS NULL OR department_id = ?) AND status != 'cancelled' AND date >= ?")
        .get(deptId, d).c,
      registeredEvents: db.prepare('SELECT COUNT(*) AS c FROM event_registrations WHERE student_id = ?').get(user.id).c,
      availableClubs: db.prepare('SELECT COUNT(*) AS c FROM clubs WHERE department_id IS NULL OR department_id = ?').get(deptId).c,
      unreadNotifications,
    })
  }),
)

router.get(
  '/audit-logs',
  authorizeRoles('admin', 'hod'),
  asyncHandler(async (req, res) => {
    const db = getDb()
    const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 200)
    const rows =
      req.user.role === 'admin'
        ? db.prepare('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT ?').all(limit)
        : db.prepare('SELECT * FROM audit_logs WHERE department_id = ? ORDER BY created_at DESC LIMIT ?').all(req.user.departmentId || '', limit)

    res.json(
      rows.map((r) => ({
        id: r.id,
        actorId: r.actor_id,
        actorName: r.actor_name,
        actorRole: r.actor_role,
        departmentId: r.department_id || '',
        action: r.action,
        entityType: r.entity_type,
        entityId: r.entity_id,
        summary: r.summary,
        date: r.date,
        createdAt: r.created_at,
      })),
    )
  }),
)

module.exports = router
