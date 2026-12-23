const bcrypt = require('bcrypt')
const env = require('../config/env')
const { getDb } = require('./connection')
const { applySchema } = require('./schema')
const { dayOffset, today, nowIso } = require('../utils/dates')

const departments = [
  { id: 'd-aids', code: 'AI & DS', name: 'Artificial Intelligence & Data Science' },
  { id: 'd-cse', code: 'CSE', name: 'Computer Science & Engineering' },
  { id: 'd-ece', code: 'ECE', name: 'Electronics & Communication Engineering' },
  { id: 'd-mech', code: 'Mechanical', name: 'Mechanical Engineering' },
  { id: 'd-civil', code: 'Civil', name: 'Civil Engineering' },
  { id: 'd-eee', code: 'EEE', name: 'Electrical & Electronics Engineering' },
]

const firstNames = [
  'Aarav', 'Diya', 'Karthik', 'Meera', 'Rahul', 'Sneha', 'Vignesh', 'Priya', 'Arjun', 'Kavya',
  'Surya', 'Ananya', 'Harish', 'Nithya', 'Gokul', 'Divya', 'Pranav', 'Lakshmi', 'Ashwin', 'Swetha',
]
const initials = ['R', 'S', 'K', 'M', 'P', 'V', 'N']
const phone = (n) => `98${String(40000000 + n * 7919).slice(-8)}`
const email = (name, id) => `${name.split(' ')[0].toLowerCase()}.${id.toLowerCase()}@campusconnect.edu`

function buildStudents() {
  const plan = [
    ['d-aids', 'AD', 18],
    ['d-cse', 'CS', 16],
    ['d-ece', 'EC', 12],
    ['d-mech', 'ME', 9],
    ['d-civil', 'CE', 7],
    ['d-eee', 'EE', 8],
  ]
  let n = 0
  return plan.flatMap(([departmentId, code, count]) =>
    Array.from({ length: count }, (_, i) => {
      n += 1
      const year = i === 0 ? '3' : String((i % 4) + 1)
      const section = i === 0 ? 'A' : ['A', 'B'][Math.floor(i / 4) % 2]
      const registerNo = `731123${code}${String(i + 1).padStart(3, '0')}`
      const name = `${firstNames[(n - 1) % firstNames.length]} ${initials[n % initials.length]}`
      return {
        id: `s${n}`,
        name,
        registerNo,
        departmentId,
        year,
        section,
        email: email(name, registerNo),
        phone: phone(n),
        active: 1,
        createdAt: dayOffset(-120 + n),
      }
    }),
  )
}

function buildStaff(list, prefix, idPrefix, defaultDesignationFn) {
  return list.map(([departmentId, name], i) => {
    const loginId = `${prefix}${1001 + i}`
    const cleanName = name.replace(/^(Dr\.|Prof\.|Mr\.|Ms\.) /, '')
    return {
      id: `${idPrefix}${i + 1}`,
      employeeId: loginId,
      name,
      departmentId,
      designation: defaultDesignationFn(i),
      email: email(cleanName, loginId),
      phone: phone(Number(loginId.replace(/\D/g, ''))),
      active: 1,
      createdAt: dayOffset(-300),
    }
  })
}

async function seedDemoDatabase(db, adminId = 'a1', adminName = 'Ramesh Chandran') {
  const existingDepts = db.prepare('SELECT COUNT(*) AS cnt FROM departments').get().cnt
  if (existingDepts > 0) {
    return { seeded: false, reason: 'Departments already exist' }
  }

  const defaultHash = await bcrypt.hash(env.defaultUserPassword, env.bcryptRounds)
  const studentDemoHash = await bcrypt.hash(process.env.DEMO_STUDENT_PASSWORD || 'Student@123', env.bcryptRounds)
  const teacherDemoHash = await bcrypt.hash(process.env.DEMO_TEACHER_PASSWORD || 'Teacher@123', env.bcryptRounds)
  const hodDemoHash = await bcrypt.hash(process.env.DEMO_HOD_PASSWORD || 'Hod@123', env.bcryptRounds)

  const students = buildStudents()
  const teachers = buildStaff(
    [
      ['d-aids', 'Ms. Revathi Kumar'], ['d-aids', 'Mr. Suresh Babu'], ['d-aids', 'Ms. Farhana Begum'],
      ['d-cse', 'Mr. Dinesh Raj'], ['d-cse', 'Ms. Janani Mohan'], ['d-cse', 'Mr. Joseph Antony'],
      ['d-ece', 'Ms. Deepa Sundar'], ['d-ece', 'Mr. Manoj Prabhu'],
      ['d-mech', 'Mr. Senthil Nathan'], ['d-mech', 'Ms. Uma Devi'],
      ['d-civil', 'Mr. Bala Murugan'], ['d-eee', 'Ms. Shalini Ravi'],
    ],
    'TCH',
    't',
    (i) => (i % 3 === 0 ? 'Associate Professor' : 'Assistant Professor'),
  )
  const hods = buildStaff(
    [
      ['d-aids', 'Dr. Anitha Raman'], ['d-cse', 'Dr. Prakash Iyer'], ['d-ece', 'Dr. Malathi Krishnan'],
      ['d-mech', 'Dr. Ganesan Velu'], ['d-civil', 'Dr. Sudha Narayanan'], ['d-eee', 'Dr. Imran Sheriff'],
    ],
    'HOD',
    'h',
    () => 'Professor & Head',
  )

  const now = nowIso()

  const runSeed = db.transaction(() => {
    const insertDept = db.prepare(`
      INSERT INTO departments (id, code, name, hod_id, created_at, updated_at)
      VALUES (?, ?, ?, NULL, ?, ?)
    `)
    for (const d of departments) {
      insertDept.run(d.id, d.code, d.name, now, now)
    }

    const insertUser = db.prepare(`
      INSERT INTO users (id, login_id, password_hash, role, name, email, phone, department_id, designation, active, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    const insertStudent = db.prepare(`
      INSERT INTO students (user_id, register_no, year, section) VALUES (?, ?, ?, ?)
    `)
    for (const s of students) {
      const hash = s.registerNo === '731123AD001' ? studentDemoHash : defaultHash
      insertUser.run(s.id, s.registerNo, hash, 'student', s.name, s.email, s.phone, s.departmentId, null, s.active, s.createdAt, now)
      insertStudent.run(s.id, s.registerNo, s.year, s.section)
    }

    const insertTeacher = db.prepare(`
      INSERT INTO teachers (user_id, employee_id, designation) VALUES (?, ?, ?)
    `)
    for (const t of teachers) {
      const hash = t.employeeId === 'TCH1001' ? teacherDemoHash : defaultHash
      insertUser.run(t.id, t.employeeId, hash, 'teacher', t.name, t.email, t.phone, t.departmentId, t.designation, t.active, t.createdAt, now)
      insertTeacher.run(t.id, t.employeeId, t.designation)
    }

    // Seed an initial class for AI & DS III Year A with TCH1001 as Advisor and TCH1002 as Co-Advisor
    db.prepare(`
      INSERT INTO classes (id, name, department_id, year, section, advisor_id, co_advisor_id, status, created_at, updated_at)
      VALUES ('cls-aids-3a', 'III Year A', 'd-aids', '3', 'A', 't1', 't2', 'active', ?, ?)
    `).run(now, now)
    db.prepare(`
      UPDATE students
      SET class_id = 'cls-aids-3a'
      WHERE year = '3' AND section = 'A' AND user_id IN (SELECT id FROM users WHERE department_id = 'd-aids' AND role = 'student')
    `).run()

    const updateDeptHod = db.prepare('UPDATE departments SET hod_id = ?, updated_at = ? WHERE id = ?')
    for (const h of hods) {
      const hash = h.employeeId === 'HOD1001' ? hodDemoHash : defaultHash
      insertUser.run(h.id, h.employeeId, hash, 'hod', h.name, h.email, h.phone, h.departmentId, h.designation, h.active, h.createdAt, now)
      updateDeptHod.run(h.id, now, h.departmentId)
    }

    const insertAnn = db.prepare(`
      INSERT INTO announcements (
        id, title, description, author_id, author_name, department_id,
        target_type, target_department_id, target_year, target_section, target_role,
        important, date, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)

    const annData = [
      ['an1', 'End semester examination timetable', 'The end semester timetable has been released. Check your hall and session before the first examination and carry your ID card.', adminId, adminName, null, 'college', null, null, null, null, 1, dayOffset(-1)],
      ['an2', 'Library working hours extended', 'The central library will stay open until 8.00 PM on working days during the examination period.', adminId, adminName, null, 'college', null, null, null, null, 0, dayOffset(-4)],
      ['an3', 'AI & DS project review schedule', 'Final year and third year project reviews begin next week. Submit your abstract to your guide in advance.', 'h1', 'Dr. Anitha Raman', 'd-aids', 'department', 'd-aids', null, null, null, 1, dayOffset(-2)],
      ['an4', 'Machine Learning lab record submission', 'Third year students must submit completed lab records before the practical examination.', 't1', 'Ms. Revathi Kumar', 'd-aids', 'year', 'd-aids', '3', null, null, 0, dayOffset(-3)],
      ['an5', 'Section A doubt clearing session', 'An extra session on probability and statistics will be held after class hours for III Year A.', 't1', 'Ms. Revathi Kumar', 'd-aids', 'section', 'd-aids', '3', 'A', null, 0, dayOffset(-5)],
      ['an6', 'Faculty meeting on internal assessment', 'All AI & DS faculty members are requested to attend with the internal mark statements.', 'h1', 'Dr. Anitha Raman', 'd-aids', 'role', 'd-aids', null, null, 'teacher', 0, dayOffset(-6)],
      ['an7', 'Student ID card renewal', 'Students whose ID cards expire this year should apply for renewal at the office.', adminId, adminName, null, 'role', null, null, null, 'student', 0, dayOffset(-8)],
      ['an8', 'CSE coding practice sessions', 'Weekly placement-oriented coding practice resumes in the CSE lab.', 'h2', 'Dr. Prakash Iyer', 'd-cse', 'department', 'd-cse', null, null, null, 0, dayOffset(-7)],
      ['an9', 'ECE industrial visit consent forms', 'Submit signed consent forms for the industrial visit to your class advisor.', 't7', 'Ms. Deepa Sundar', 'd-ece', 'department', 'd-ece', null, null, null, 0, dayOffset(-9)],
    ]
    for (const a of annData) {
      insertAnn.run(...a, now, now)
    }

    const insertClub = db.prepare(`
      INSERT INTO clubs (id, name, department_id, coordinator, description, activity_title, activity_date, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    const clubsData = [
      ['c1', 'Data Science Club', 'd-aids', 'Ms. Farhana Begum', 'Hands-on analytics, datasets and model building.', 'Kaggle-style practice challenge', dayOffset(4)],
      ['c2', 'AI Innovators', 'd-aids', 'Mr. Suresh Babu', 'Student projects in applied artificial intelligence.', 'Project idea pitching', dayOffset(11)],
      ['c3', 'Coding Club', 'd-cse', 'Ms. Janani Mohan', 'Problem solving and competitive programming.', 'Weekly contest', dayOffset(2)],
      ['c4', 'Robotics Club', 'd-ece', 'Mr. Manoj Prabhu', 'Embedded systems and autonomous robots.', 'Line follower build session', dayOffset(6)],
      ['c5', 'Literary Society', null, 'Ms. Uma Devi', 'Debate, writing and public speaking for all departments.', 'Open debate', dayOffset(8)],
      ['c6', 'Eco Club', null, 'Mr. Bala Murugan', 'Campus sustainability and tree planting drives.', 'Campus clean-up drive', dayOffset(13)],
      ['c7', 'Auto Enthusiasts', 'd-mech', 'Mr. Senthil Nathan', 'Vehicle design and workshop practice.', 'Engine teardown demo', dayOffset(9)],
    ]
    for (const c of clubsData) {
      insertClub.run(...c, now, now)
    }

    const insertEvent = db.prepare(`
      INSERT INTO events (id, name, image, date, time, venue, organizer, department_id, capacity, description, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'scheduled', ?, ?)
    `)
    const eventsData = [
      ['e1', 'National Level Technical Symposium', '/images/tech.svg', dayOffset(12), '09:30', 'Main Auditorium', 'Student Council', null, 300, 'Paper presentations, quizzes and project expo.'],
      ['e2', 'Annual Cultural Fest', '/images/cultural.svg', dayOffset(24), '10:00', 'Open Air Theatre', 'Cultural Committee', null, 500, 'Music, dance and theatre performances.'],
      ['e3', 'Generative AI Workshop', '/images/workshop.svg', dayOffset(6), '10:00', 'AI Lab 2', 'Data Science Club', 'd-aids', 40, 'A one-day practical workshop on building with language models.'],
      ['e4', 'Data Visualisation Seminar', '/images/seminar.svg', dayOffset(18), '14:00', 'Seminar Hall B', 'AI & DS Department', 'd-aids', 80, 'Principles of clear and honest charts.'],
      ['e5', 'Inter-Department Sports Meet', '/images/sports.svg', dayOffset(30), '08:00', 'College Ground', 'Physical Education', null, 400, 'Track, field and team events.'],
      ['e6', 'Hack Night', '/images/tech.svg', dayOffset(9), '17:00', 'CSE Lab 1', 'Coding Club', 'd-cse', 60, 'An overnight build sprint.'],
      ['e7', 'IoT Hands-on Training', '/images/workshop.svg', dayOffset(15), '09:00', 'ECE Lab 3', 'Robotics Club', 'd-ece', 35, 'Sensors and microcontrollers from the ground up.'],
      ['e8', 'Alumni Career Talk', '/images/seminar.svg', dayOffset(-10), '11:00', 'Main Auditorium', 'Placement Cell', null, 250, 'Alumni share their career journeys.'],
    ]
    for (const e of eventsData) {
      insertEvent.run(...e, now, now)
    }

    const insertReg = db.prepare(`
      INSERT INTO event_registrations (id, event_id, student_id, date, created_at)
      VALUES (?, ?, ?, ?, ?)
    `)
    const regsData = [
      ['e1', 's1'], ['e3', 's2'], ['e3', 's3'], ['e1', 's19'], ['e2', 's2'], ['e6', 's19'], ['e6', 's20'],
      ['e7', 's35'], ['e8', 's1'], ['e8', 's4'], ['e4', 's5'], ['e2', 's36'], ['e5', 's47'],
    ]
    regsData.forEach(([eventId, studentId], i) => {
      insertReg.run(`r${i + 1}`, eventId, studentId, dayOffset(-12 + (i % 8)), now)
    })

    const insertNotif = db.prepare(`
      INSERT INTO notifications (
        id, title, message, target_type, target_department_id, target_year,
        target_section, target_role, target_user_id, announcement_id, date, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?)
    `)
    const notifsData = [
      ['n1', 'Examination timetable published', 'Open Announcements to view the details.', 'college', null, null, null, null, dayOffset(-1)],
      ['n2', 'Workshop registrations open', 'Seats for the Generative AI Workshop are limited.', 'department', 'd-aids', null, null, null, dayOffset(-2)],
      ['n3', 'Symposium registrations open', 'Register from Upcoming Events.', 'role', null, null, null, 'student', dayOffset(-3)],
      ['n4', 'Internal marks due', 'Upload internal assessment marks this week.', 'role', null, null, null, 'teacher', dayOffset(-2)],
      ['n5', 'Department report requested', 'Submit the monthly department report.', 'role', null, null, null, 'hod', dayOffset(-4)],
      ['n6', 'Welcome to CampusConnect', 'Your portal account is ready.', 'college', null, null, null, null, dayOffset(-20)],
    ]
    for (const n of notifsData) {
      insertNotif.run(...n, now)
    }

    const insertAudit = db.prepare(`
      INSERT INTO audit_logs (
        id, actor_id, actor_name, actor_role, department_id,
        action, entity_type, entity_id, summary, details, ip_address, date, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?)
    `)
    insertAudit.run('ac1', 't1', 'Ms. Revathi Kumar', 'teacher', 'd-aids', 'CREATE', 'announcement', 'an4', 'Ms. Revathi Kumar published "Machine Learning lab record submission"', dayOffset(-3), now)
    insertAudit.run('ac2', 'h1', 'Dr. Anitha Raman', 'hod', 'd-aids', 'CREATE', 'announcement', 'an3', 'Dr. Anitha Raman published "AI & DS project review schedule"', dayOffset(-2), now)
    insertAudit.run('ac3', 'h1', 'Dr. Anitha Raman', 'hod', 'd-aids', 'VERIFY', 'student', null, 'Student records verified for III Year A', dayOffset(-6), now)
    insertAudit.run('ac0', adminId, adminName, 'admin', null, 'SEED', 'system', null, `Database seeded on ${today()}`, today(), now)
  })

  runSeed()
  return { seeded: true }
}

if (require.main === module) {
  const db = getDb()
  applySchema(db)
  const admin = db.prepare("SELECT id, name FROM users WHERE role = 'admin' LIMIT 1").get()
  seedDemoDatabase(db, admin?.id || 'a1', admin?.name || env.admin.name)
    .then((res) => {
      console.log('Seed result:', res)
      process.exit(0)
    })
    .catch((err) => {
      console.error('Seed failed:', err)
      process.exit(1)
    })
}

module.exports = { seedDemoDatabase }
