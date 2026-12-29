const bcrypt = require('bcrypt')
const env = require('../config/env')
const { getDb } = require('./connection')
const { applySchema } = require('./schema')
const { dayOffset, today, nowIso } = require('../utils/dates')

const DEPARTMENTS = [
  { id: 'd-aids', code: 'AI & DS', name: 'Artificial Intelligence & Data Science', description: 'Undergraduate program in AI, machine learning, and data engineering.' },
  { id: 'd-cse', code: 'CSE', name: 'Computer Science & Engineering', description: 'Core computing, algorithms, distributed systems, and software engineering.' },
  { id: 'd-ece', code: 'ECE', name: 'Electronics & Communication Engineering', description: 'VLSI, embedded systems, signal processing, and telecommunications.' },
  { id: 'd-mech', code: 'MECH', name: 'Mechanical Engineering', description: 'Thermodynamics, manufacturing, robotics, and CAD/CAM systems.' },
  { id: 'd-civil', code: 'CIVIL', name: 'Civil Engineering', description: 'Structural engineering, transportation, and sustainable infrastructure.' },
  { id: 'd-eee', code: 'EEE', name: 'Electrical & Electronics Engineering', description: 'Power systems, control engineering, and renewable energy.' },
]

const YEARS = [
  ['1', 'I Year'],
  ['2', 'II Year'],
  ['3', 'III Year'],
  ['4', 'IV Year'],
]
const SECTIONS = ['A', 'B', 'C']
const STUDENTS_PER_CLASS = 5

const STUDENT_FIRST_NAMES = [
  'Aarav', 'Aditi', 'Akash', 'Ananya', 'Arjun', 'Ashwin', 'Bhavna', 'Chaitanya', 'Deepak', 'Devika',
  'Diya', 'Gokul', 'Harish', 'Ishaan', 'Janani', 'Karthik', 'Kavya', 'Keerthana', 'Krishna', 'Lakshmi',
  'Madhav', 'Meera', 'Mithun', 'Nandini', 'Nikhil', 'Nithya', 'Pranav', 'Priya', 'Rahul', 'Rakshita',
  'Rohan', 'Sahana', 'Sanjay', 'Shreya', 'Siddharth', 'Sneha', 'Surya', 'Swetha', 'Varun', 'Vignesh',
]

const LAST_NAMES = [
  'Subramanian', 'Narayanan', 'Krishnan', 'Venkatesh', 'Sundaram', 'Raghavan', 'Natarajan', 'Balasubramanian',
  'Iyer', 'Nair', 'Menon', 'Pillai', 'Rao', 'Sharma', 'Patel', 'Reddy', 'Kulkarni', 'Desai', 'Verma', 'Joshi',
]

const TEACHER_FIRST_NAMES = [
  'Revathi', 'Suresh', 'Farhana', 'Dinesh', 'Janani', 'Joseph', 'Deepa', 'Manoj', 'Senthil', 'Uma',
  'Bala', 'Shalini', 'Aravind', 'Gayathri', 'Pradeep', 'Kavitha', 'Ramesh', 'Padma', 'Vinoth', 'Saranya',
  'Karthikeyan', 'Nirmala', 'Rajesh', 'Suganya', 'Mahesh', 'Priyadharshini', 'Sathish', 'Lavanya', 'Venkat', 'Poornima',
  'Ashok', 'Hemalatha', 'Murugan', 'Kalyani', 'Vasanth', 'Meenakshi',
]

const HOD_DATA = [
  ['d-aids', 'Dr. Anitha Raman'],
  ['d-cse', 'Dr. Prakash Iyer'],
  ['d-ece', 'Dr. Malathi Krishnan'],
  ['d-mech', 'Dr. Ganesan Velu'],
  ['d-civil', 'Dr. Sudha Narayanan'],
  ['d-eee', 'Dr. Imran Sheriff'],
]

const phoneFor = (n) => `98${String(40000000 + n * 7919).slice(-8)}`
const emailFor = (name, loginId) =>
  `${name.replace(/^(Dr\.|Prof\.|Mr\.|Ms\.)\s+/i, '').split(' ')[0].toLowerCase()}.${loginId.toLowerCase()}@campusconnect.edu`

function buildRealisticDataset() {
  const hods = HOD_DATA.map(([departmentId, name], i) => {
    const loginId = `HOD${String(i + 1).padStart(3, '0')}`
    return {
      id: `h-${i + 1}`,
      loginId,
      name,
      departmentId,
      designation: 'Professor & Head',
      email: emailFor(name, loginId),
      phone: phoneFor(100 + i),
      createdAt: dayOffset(-360),
    }
  })

  const teachers = []
  const classes = []
  const students = []
  let teacherSeq = 0
  let studentSeq = 0

  for (let dIdx = 0; dIdx < DEPARTMENTS.length; dIdx += 1) {
    const dept = DEPARTMENTS[dIdx]
    const deptTeachers = []

    // 4 years * 3 sections = 12 classes; 2 distinct non-conflicting teachers per class = 24 teachers per dept
    for (let t = 0; t < 24; t += 1) {
      teacherSeq += 1
      const loginId = `TCH${String(teacherSeq).padStart(3, '0')}`
      const first = TEACHER_FIRST_NAMES[(teacherSeq - 1) % TEACHER_FIRST_NAMES.length]
      const last = LAST_NAMES[(teacherSeq * 3 + dIdx) % LAST_NAMES.length]
      const prefix = t % 4 === 0 ? 'Dr.' : t % 2 === 0 ? 'Ms.' : 'Mr.'
      const name = `${prefix} ${first} ${last}`
      const designation = t % 5 === 0 ? 'Professor' : t % 3 === 0 ? 'Associate Professor' : 'Assistant Professor'
      const teacher = {
        id: `t-${teacherSeq}`,
        loginId,
        name,
        departmentId: dept.id,
        designation,
        email: emailFor(name, loginId),
        phone: phoneFor(500 + teacherSeq),
        createdAt: dayOffset(-300 + (teacherSeq % 45)),
      }
      teachers.push(teacher)
      deptTeachers.push(teacher)
    }

    let classIdx = 0
    for (const [yearValue, yearLabel] of YEARS) {
      for (const section of SECTIONS) {
        const advisor = deptTeachers[classIdx * 2]
        const coAdvisor = deptTeachers[classIdx * 2 + 1]
        if (!advisor || !coAdvisor || advisor.id === coAdvisor.id) {
          throw new Error(`Insufficient eligible teachers in department ${dept.code} for ${yearLabel} ${section}`)
        }
        classIdx += 1
        const clsId = `cls-${dept.id.replace('d-', '')}-${yearValue}${section.toLowerCase()}`
        classes.push({
          id: clsId,
          name: `${yearLabel} ${section}`,
          departmentId: dept.id,
          year: yearValue,
          section,
          advisorId: advisor.id,
          coAdvisorId: coAdvisor.id,
        })

        for (let s = 0; s < STUDENTS_PER_CLASS; s += 1) {
          studentSeq += 1
          const loginId = `STD${String(studentSeq).padStart(4, '0')}`
          const first = STUDENT_FIRST_NAMES[(studentSeq - 1) % STUDENT_FIRST_NAMES.length]
          const last = LAST_NAMES[(studentSeq * 7 + dIdx + s) % LAST_NAMES.length]
          const name = `${first} ${last}`
          students.push({
            id: `s-${studentSeq}`,
            loginId,
            name,
            departmentId: dept.id,
            year: yearValue,
            section,
            classId: clsId,
            email: emailFor(name, loginId),
            phone: phoneFor(1000 + studentSeq),
            createdAt: dayOffset(-180 + (studentSeq % 90)),
          })
        }
      }
    }
  }

  return { departments: DEPARTMENTS, hods, teachers, classes, students }
}

async function seedDemoDatabase(db, adminId = 'a1', adminName = 'Ramesh Chandran') {
  if (process.env.NODE_ENV !== 'test') {
    throw new Error('Demo data seeding is restricted to the automated test environment.')
  }
  const existingDepts = db.prepare('SELECT COUNT(*) AS cnt FROM departments').get().cnt
  if (existingDepts > 0) {
    return { seeded: false, reason: 'Departments already exist' }
  }

  const { departments, hods, teachers, classes, students } = buildRealisticDataset()
  const now = nowIso()

  // Pre-hash each user's loginId as their initial password
  const hashMap = new Map()
  for (const h of hods) hashMap.set(h.loginId, await bcrypt.hash(h.loginId, env.bcryptRounds))
  for (const t of teachers) hashMap.set(t.loginId, await bcrypt.hash(t.loginId, env.bcryptRounds))
  for (const s of students) hashMap.set(s.loginId, await bcrypt.hash(s.loginId, env.bcryptRounds))

  const runSeed = db.transaction(() => {
    const insertDept = db.prepare(`
      INSERT INTO departments (id, code, name, description, hod_id, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, NULL, 'active', ?, ?)
    `)
    for (const d of departments) {
      insertDept.run(d.id, d.code, d.name, d.description, now, now)
    }

    const insertUser = db.prepare(`
      INSERT INTO users (
        id, login_id, password_hash, role, name, email, phone, department_id, designation,
        active, account_status, account_activated_at, must_change_password, password_changed_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'active', ?, 1, NULL, ?, ?)
    `)

    const updateDeptHod = db.prepare('UPDATE departments SET hod_id = ?, updated_at = ? WHERE id = ?')
    for (const h of hods) {
      insertUser.run(h.id, h.loginId, hashMap.get(h.loginId), 'hod', h.name, h.email, h.phone, h.departmentId, h.designation, now, h.createdAt, now)
      updateDeptHod.run(h.id, now, h.departmentId)
    }

    const insertTeacher = db.prepare('INSERT INTO teachers (user_id, employee_id, designation) VALUES (?, ?, ?)')
    for (const t of teachers) {
      insertUser.run(t.id, t.loginId, hashMap.get(t.loginId), 'teacher', t.name, t.email, t.phone, t.departmentId, t.designation, now, t.createdAt, now)
      insertTeacher.run(t.id, t.loginId, t.designation)
    }

    const insertClass = db.prepare(`
      INSERT INTO classes (id, name, department_id, year, section, advisor_id, co_advisor_id, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)
    `)
    for (const c of classes) {
      insertClass.run(c.id, c.name, c.departmentId, c.year, c.section, c.advisorId, c.coAdvisorId, now, now)
    }

    const insertStudent = db.prepare(`
      INSERT INTO students (user_id, register_no, year, section, class_id)
      VALUES (?, ?, ?, ?, ?)
    `)
    for (const s of students) {
      insertUser.run(s.id, s.loginId, hashMap.get(s.loginId), 'student', s.name, s.email, s.phone, s.departmentId, null, now, s.createdAt, now)
      insertStudent.run(s.id, s.loginId, s.year, s.section, s.classId)
    }

    db.prepare('INSERT INTO id_sequences (role, last_number) VALUES (?, ?) ON CONFLICT(role) DO UPDATE SET last_number = excluded.last_number').run('hod', hods.length)
    db.prepare('INSERT INTO id_sequences (role, last_number) VALUES (?, ?) ON CONFLICT(role) DO UPDATE SET last_number = excluded.last_number').run('teacher', teachers.length)
    db.prepare('INSERT INTO id_sequences (role, last_number) VALUES (?, ?) ON CONFLICT(role) DO UPDATE SET last_number = excluded.last_number').run('student', students.length)

    const insertAnn = db.prepare(`
      INSERT INTO announcements (
        id, title, description, author_id, author_name, creator_role, department_id,
        target_type, target_department_id, target_year, target_section, target_role,
        important, date, expiry_date, status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', 'active', ?, ?)
    `)
    const annData = [
      ['an-1', 'Academic Semester Calendar Published', 'Please review the academic schedule, examination dates, and attendance guidelines for the current semester.', adminId, adminName, 'admin', null, 'college', null, null, null, null, 1, dayOffset(-1)],
      ['an-2', 'Central Library Extended Hours', 'The central library will remain open until 8:00 PM on all working days.', adminId, adminName, 'admin', null, 'college', null, null, null, null, 0, dayOffset(-3)],
      ['an-3', 'AI & DS Project Review Schedule', 'Third and final year project reviews begin next week. Submit abstracts to your assigned advisors.', hods[0].id, hods[0].name, 'hod', 'd-aids', 'department', 'd-aids', null, null, null, 1, dayOffset(-2)],
      ['an-4', 'CSE Coding & Systems Colloquium', 'Weekly problem-solving and systems architecture sessions resume in CSE Block.', hods[1].id, hods[1].name, 'hod', 'd-cse', 'department', 'd-cse', null, null, null, 0, dayOffset(-4)],
    ]
    for (const a of annData) {
      insertAnn.run(...a, now, now)
    }

    const insertClub = db.prepare(`
      INSERT INTO clubs (id, name, department_id, category, coordinator, description, activity_title, activity_date, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)
    `)
    const clubsData = [
      ['c-1', 'Data Science Society', 'd-aids', 'Technical', teachers[0].name, 'Applied machine learning, datasets, and analytics workshops.', 'Model Evaluation Workshop', dayOffset(5)],
      ['c-2', 'ACM Coding Chapter', 'd-cse', 'Technical', teachers[24].name, 'Algorithms, competitive programming, and open-source sprints.', 'Weekly Algorithm Contest', dayOffset(3)],
      ['c-3', 'Robotics & Embedded Systems Club', 'd-ece', 'Technical', teachers[48].name, 'Microcontrollers, sensors, and autonomous hardware builds.', 'Sensor Interfacing Lab', dayOffset(7)],
      ['c-4', 'Campus Sustainability Forum', null, 'Social', teachers[96].name, 'Green campus initiatives, energy audits, and tree planting.', 'Campus Energy Audit', dayOffset(10)],
    ]
    for (const c of clubsData) {
      insertClub.run(...c, now, now)
    }

    const insertEvent = db.prepare(`
      INSERT INTO events (
        id, name, image, category, date, time, end_time, registration_deadline,
        venue, organizer, department_id, club_id, capacity, description, status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'scheduled', ?, ?)
    `)
    const eventsData = [
      ['e-1', 'Annual Technical Symposium', '/images/tech.svg', 'Symposium', dayOffset(14), '09:30', '16:30', dayOffset(12), 'Main Auditorium', 'Academic Council', null, null, 300, 'Inter-departmental technical paper presentations and project showcase.'],
      ['e-2', 'Applied AI & Data Engineering Seminar', '/images/seminar.svg', 'Seminar', dayOffset(8), '10:00', '13:00', dayOffset(6), 'AI & DS Seminar Hall', 'Data Science Society', 'd-aids', 'c-1', 80, 'Industry talk on production data pipelines and model evaluation.'],
      ['e-3', 'Inter-Department Sports Meet', '/images/sports.svg', 'Sports', dayOffset(22), '08:00', '17:00', dayOffset(19), 'College Ground', 'Physical Education', null, null, 400, 'Track, field, and team tournaments across departments.'],
    ]
    for (const e of eventsData) {
      insertEvent.run(...e, now, now)
    }

    const insertNotif = db.prepare(`
      INSERT INTO notifications (
        id, title, message, notification_type, related_entity_type, related_entity_id,
        target_type, target_department_id, target_year, target_section, target_role, target_user_id,
        announcement_id, date, created_at
      ) VALUES (?, ?, ?, 'general', '', '', ?, ?, NULL, NULL, ?, NULL, NULL, ?, ?)
    `)
    insertNotif.run('n-1', 'Welcome to CampusConnect', 'Your college portal account has been initialized.', 'college', null, null, today(), now)
    insertNotif.run('n-2', 'Academic Calendar Published', 'Review the semester schedule in Announcements.', 'college', null, null, dayOffset(-1), now)

    db.prepare(`
      INSERT INTO audit_logs (
        id, actor_id, actor_name, actor_role, department_id,
        action, entity_type, entity_id, summary, details, ip_address, date, created_at
      ) VALUES (?, ?, ?, 'admin', NULL, 'SEED', 'system', NULL, ?, NULL, NULL, ?, ?)
    `).run(
      'ac-seed',
      adminId,
      adminName,
      `Initialized realistic dataset (${departments.length} departments, ${classes.length} classes, ${hods.length} HODs, ${teachers.length} teachers, ${students.length} students)`,
      today(),
      now,
    )
  })

  runSeed()
  return {
    seeded: true,
    counts: {
      departments: departments.length,
      hods: hods.length,
      teachers: teachers.length,
      classes: classes.length,
      students: students.length,
    },
  }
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

module.exports = { seedDemoDatabase, buildRealisticDataset }
