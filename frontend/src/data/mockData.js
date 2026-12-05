// Seed records. Dates are relative to the first run so "upcoming" items stay upcoming.
const day = (offset) => {
  const d = new Date()
  d.setDate(d.getDate() + offset)
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

const departments = [
  { id: 'd-aids', code: 'AI & DS', name: 'Artificial Intelligence & Data Science' },
  { id: 'd-cse', code: 'CSE', name: 'Computer Science & Engineering' },
  { id: 'd-ece', code: 'ECE', name: 'Electronics & Communication Engineering' },
  { id: 'd-mech', code: 'Mechanical', name: 'Mechanical Engineering' },
  { id: 'd-civil', code: 'Civil', name: 'Civil Engineering' },
  { id: 'd-eee', code: 'EEE', name: 'Electrical & Electronics Engineering' },
]

const firstNames = ['Aarav', 'Diya', 'Karthik', 'Meera', 'Rahul', 'Sneha', 'Vignesh', 'Priya', 'Arjun', 'Kavya', 'Surya', 'Ananya', 'Harish', 'Nithya', 'Gokul', 'Divya', 'Pranav', 'Lakshmi', 'Ashwin', 'Swetha']
const initials = ['R', 'S', 'K', 'M', 'P', 'V', 'N']
const phone = (n) => `98${String(40000000 + n * 7919).slice(-8)}`
const email = (name, id) => `${name.split(' ')[0].toLowerCase()}.${id.toLowerCase()}@campusconnect.edu`

// Students per department
const plan = [['d-aids', 'AD', 18], ['d-cse', 'CS', 16], ['d-ece', 'EC', 12], ['d-mech', 'ME', 9], ['d-civil', 'CE', 7], ['d-eee', 'EE', 8]]
let n = 0
const students = plan.flatMap(([departmentId, code, count]) =>
  Array.from({ length: count }, (_, i) => {
    n += 1
    // The first AI & DS student is the demo login (III Year, section A).
    const year = i === 0 ? '3' : String((i % 4) + 1)
    const section = i === 0 ? 'A' : ['A', 'B'][Math.floor(i / 4) % 2]
    const registerNo = `731123${code}${String(i + 1).padStart(3, '0')}`
    const name = `${firstNames[(n - 1) % firstNames.length]} ${initials[n % initials.length]}`
    return { id: `s${n}`, name, registerNo, departmentId, year, section, email: email(name, registerNo), phone: phone(n), active: true, createdAt: day(-120 + n) }
  }),
)

const staff = (id, employeeId, name, departmentId, designation) => ({
  id, employeeId, name, departmentId, designation,
  email: email(name.replace(/^(Dr\.|Prof\.|Mr\.|Ms\.) /, ''), employeeId),
  phone: phone(Number(employeeId.replace(/\D/g, ''))),
  active: true, createdAt: day(-300),
})

const teachers = [
  ['d-aids', 'Ms. Revathi Kumar'], ['d-aids', 'Mr. Suresh Babu'], ['d-aids', 'Ms. Farhana Begum'],
  ['d-cse', 'Mr. Dinesh Raj'], ['d-cse', 'Ms. Janani Mohan'], ['d-cse', 'Mr. Joseph Antony'],
  ['d-ece', 'Ms. Deepa Sundar'], ['d-ece', 'Mr. Manoj Prabhu'],
  ['d-mech', 'Mr. Senthil Nathan'], ['d-mech', 'Ms. Uma Devi'],
  ['d-civil', 'Mr. Bala Murugan'], ['d-eee', 'Ms. Shalini Ravi'],
].map(([dept, name], i) => staff(`t${i + 1}`, `TCH${1001 + i}`, name, dept, i % 3 === 0 ? 'Associate Professor' : 'Assistant Professor'))

const hods = [
  ['d-aids', 'Dr. Anitha Raman'], ['d-cse', 'Dr. Prakash Iyer'], ['d-ece', 'Dr. Malathi Krishnan'],
  ['d-mech', 'Dr. Ganesan Velu'], ['d-civil', 'Dr. Sudha Narayanan'], ['d-eee', 'Dr. Imran Sheriff'],
].map(([dept, name], i) => staff(`h${i + 1}`, `HOD${1001 + i}`, name, dept, 'Professor & Head'))

const admins = [{ id: 'a1', adminId: 'ADM001', name: 'Ramesh Chandran', email: 'admin@campusconnect.edu', phone: '9840012345', designation: 'Portal Administrator', departmentId: '', active: true }]

const target = (type, extra = {}) => ({ type, departmentId: '', year: '', section: '', role: '', ...extra })
const ann = (id, title, description, authorId, authorName, departmentId, tgt, offset, important = false) =>
  ({ id, title, description, authorId, authorName, departmentId, target: tgt, date: day(offset), important })

const announcements = [
  ann('an1', 'End semester examination timetable', 'The end semester timetable has been released. Check your hall and session before the first examination and carry your ID card.', 'a1', 'Ramesh Chandran', '', target('college'), -1, true),
  ann('an2', 'Library working hours extended', 'The central library will stay open until 8.00 PM on working days during the examination period.', 'a1', 'Ramesh Chandran', '', target('college'), -4),
  ann('an3', 'AI & DS project review schedule', 'Final year and third year project reviews begin next week. Submit your abstract to your guide in advance.', 'h1', 'Dr. Anitha Raman', 'd-aids', target('department', { departmentId: 'd-aids' }), -2, true),
  ann('an4', 'Machine Learning lab record submission', 'Third year students must submit completed lab records before the practical examination.', 't1', 'Ms. Revathi Kumar', 'd-aids', target('year', { departmentId: 'd-aids', year: '3' }), -3),
  ann('an5', 'Section A doubt clearing session', 'An extra session on probability and statistics will be held after class hours for III Year A.', 't1', 'Ms. Revathi Kumar', 'd-aids', target('section', { departmentId: 'd-aids', year: '3', section: 'A' }), -5),
  ann('an6', 'Faculty meeting on internal assessment', 'All AI & DS faculty members are requested to attend with the internal mark statements.', 'h1', 'Dr. Anitha Raman', 'd-aids', target('role', { departmentId: 'd-aids', role: 'teacher' }), -6),
  ann('an7', 'Student ID card renewal', 'Students whose ID cards expire this year should apply for renewal at the office.', 'a1', 'Ramesh Chandran', '', target('role', { role: 'student' }), -8),
  ann('an8', 'CSE coding practice sessions', 'Weekly placement-oriented coding practice resumes in the CSE lab.', 'h2', 'Dr. Prakash Iyer', 'd-cse', target('department', { departmentId: 'd-cse' }), -7),
  ann('an9', 'ECE industrial visit consent forms', 'Submit signed consent forms for the industrial visit to your class advisor.', 't7', 'Ms. Deepa Sundar', 'd-ece', target('department', { departmentId: 'd-ece' }), -9),
]

const club = (id, name, departmentId, coordinator, description, activityTitle, offset) =>
  ({ id, name, departmentId, coordinator, description, activityTitle, activityDate: day(offset) })
const clubs = [
  club('c1', 'Data Science Club', 'd-aids', 'Ms. Farhana Begum', 'Hands-on analytics, datasets and model building.', 'Kaggle-style practice challenge', 4),
  club('c2', 'AI Innovators', 'd-aids', 'Mr. Suresh Babu', 'Student projects in applied artificial intelligence.', 'Project idea pitching', 11),
  club('c3', 'Coding Club', 'd-cse', 'Ms. Janani Mohan', 'Problem solving and competitive programming.', 'Weekly contest', 2),
  club('c4', 'Robotics Club', 'd-ece', 'Mr. Manoj Prabhu', 'Embedded systems and autonomous robots.', 'Line follower build session', 6),
  club('c5', 'Literary Society', '', 'Ms. Uma Devi', 'Debate, writing and public speaking for all departments.', 'Open debate', 8),
  club('c6', 'Eco Club', '', 'Mr. Bala Murugan', 'Campus sustainability and tree planting drives.', 'Campus clean-up drive', 13),
  club('c7', 'Auto Enthusiasts', 'd-mech', 'Mr. Senthil Nathan', 'Vehicle design and workshop practice.', 'Engine teardown demo', 9),
]

const ev = (id, name, image, offset, time, venue, organizer, departmentId, capacity, description) =>
  ({ id, name, image: `/images/${image}.svg`, date: day(offset), time, venue, organizer, departmentId, capacity, description, status: 'scheduled' })
const events = [
  ev('e1', 'National Level Technical Symposium', 'tech', 12, '09:30', 'Main Auditorium', 'Student Council', '', 300, 'Paper presentations, quizzes and project expo.'),
  ev('e2', 'Annual Cultural Fest', 'cultural', 24, '10:00', 'Open Air Theatre', 'Cultural Committee', '', 500, 'Music, dance and theatre performances.'),
  ev('e3', 'Generative AI Workshop', 'workshop', 6, '10:00', 'AI Lab 2', 'Data Science Club', 'd-aids', 40, 'A one-day practical workshop on building with language models.'),
  ev('e4', 'Data Visualisation Seminar', 'seminar', 18, '14:00', 'Seminar Hall B', 'AI & DS Department', 'd-aids', 80, 'Principles of clear and honest charts.'),
  ev('e5', 'Inter-Department Sports Meet', 'sports', 30, '08:00', 'College Ground', 'Physical Education', '', 400, 'Track, field and team events.'),
  ev('e6', 'Hack Night', 'tech', 9, '17:00', 'CSE Lab 1', 'Coding Club', 'd-cse', 60, 'An overnight build sprint.'),
  ev('e7', 'IoT Hands-on Training', 'workshop', 15, '09:00', 'ECE Lab 3', 'Robotics Club', 'd-ece', 35, 'Sensors and microcontrollers from the ground up.'),
  ev('e8', 'Alumni Career Talk', 'seminar', -10, '11:00', 'Main Auditorium', 'Placement Cell', '', 250, 'Alumni share their career journeys.'),
]

const registrations = [
  ['e1', 's1'], ['e3', 's2'], ['e3', 's3'], ['e1', 's19'], ['e2', 's2'], ['e6', 's19'], ['e6', 's20'],
  ['e7', 's35'], ['e8', 's1'], ['e8', 's4'], ['e4', 's5'], ['e2', 's36'], ['e5', 's47'],
].map(([eventId, studentId], i) => ({ id: `r${i + 1}`, eventId, studentId, date: day(-12 + (i % 8)) }))

const note = (id, title, message, tgt, offset) => ({ id, title, message, target: tgt, date: day(offset), readBy: [] })
const notifications = [
  note('n1', 'Examination timetable published', 'Open Announcements to view the details.', target('college'), -1),
  note('n2', 'Workshop registrations open', 'Seats for the Generative AI Workshop are limited.', target('department', { departmentId: 'd-aids' }), -2),
  note('n3', 'Symposium registrations open', 'Register from Upcoming Events.', target('role', { role: 'student' }), -3),
  note('n4', 'Internal marks due', 'Upload internal assessment marks this week.', target('role', { role: 'teacher' }), -2),
  note('n5', 'Department report requested', 'Submit the monthly department report.', target('role', { role: 'hod' }), -4),
  note('n6', 'Welcome to CampusConnect', 'Your portal account is ready.', target('college'), -20),
]

const activities = [
  { id: 'ac1', departmentId: 'd-aids', text: 'Ms. Revathi Kumar published "Machine Learning lab record submission"', date: day(-3) },
  { id: 'ac2', departmentId: 'd-aids', text: 'Dr. Anitha Raman published "AI & DS project review schedule"', date: day(-2) },
  { id: 'ac3', departmentId: 'd-aids', text: 'Student records verified for III Year A', date: day(-6) },
]

export const seedData = { departments, students, teachers, hods, admins, announcements, clubs, events, registrations, notifications, activities }
