const { ACADEMIC_SQL } = require('./academicSchema')
const LEAVE_TYPES = ['Medical Leave', 'Personal Leave', 'Emergency Leave', 'On Duty (OD)', 'Other']

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS departments (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE COLLATE NOCASE,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  hod_id TEXT UNIQUE REFERENCES users(id) ON DELETE RESTRICT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  login_id TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('student', 'teacher', 'hod', 'admin')),
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL,
  department_id TEXT REFERENCES departments(id) ON DELETE RESTRICT,
  designation TEXT,
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  account_status TEXT NOT NULL DEFAULT 'active' CHECK (account_status IN ('pending', 'active', 'inactive')),
  account_activated_at TEXT,
  must_change_password INTEGER NOT NULL DEFAULT 0 CHECK (must_change_password IN (0, 1)),
  password_changed_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS account_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  purpose TEXT NOT NULL CHECK (purpose IN ('activation', 'password_reset')),
  expires_at TEXT NOT NULL,
  used_at TEXT,
  invalidated_at TEXT,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS classes (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  department_id TEXT NOT NULL REFERENCES departments(id) ON DELETE RESTRICT,
  year TEXT NOT NULL CHECK (year IN ('1', '2', '3', '4')),
  section TEXT NOT NULL CHECK (section IN ('A', 'B', 'C')),
  advisor_id TEXT REFERENCES users(id) ON DELETE RESTRICT,
  co_advisor_id TEXT REFERENCES users(id) ON DELETE RESTRICT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS students (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  register_no TEXT NOT NULL UNIQUE COLLATE NOCASE,
  year TEXT NOT NULL CHECK (year IN ('1', '2', '3', '4')),
  section TEXT NOT NULL CHECK (section IN ('A', 'B', 'C')),
  class_id TEXT REFERENCES classes(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS leave_requests (
  id TEXT PRIMARY KEY,
  applicant_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  applicant_role TEXT NOT NULL CHECK (applicant_role IN ('student','teacher','hod')),
  department_id TEXT REFERENCES departments(id) ON DELETE RESTRICT,
  department_name TEXT,
  class_id TEXT REFERENCES classes(id) ON DELETE RESTRICT,
  class_name TEXT,
  closed_department_id TEXT REFERENCES departments(id) ON DELETE RESTRICT,
  closed_class_id TEXT REFERENCES classes(id) ON DELETE RESTRICT,
  leave_type TEXT NOT NULL CHECK (leave_type IN ('${LEAVE_TYPES.join("','")}')),
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL CHECK (end_date >= start_date),
  reason TEXT NOT NULL CHECK (length(trim(reason)) > 0),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','withdrawn')),
  reviewed_by TEXT REFERENCES users(id) ON DELETE RESTRICT CHECK (reviewed_by <> applicant_id),
  review_remarks TEXT NOT NULL DEFAULT '',
  reviewed_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK ((applicant_role = 'student') = (class_id IS NOT NULL)),
  CHECK (applicant_role = 'hod' OR department_id IS NOT NULL),
  CHECK (status <> 'rejected' OR length(trim(review_remarks)) > 0),
  CHECK ((status IN ('approved','rejected')) = (reviewed_by IS NOT NULL)),
  CHECK ((reviewed_by IS NULL) = (reviewed_at IS NULL))
);
CREATE INDEX IF NOT EXISTS leave_by_applicant ON leave_requests(applicant_id, status, start_date, end_date);
CREATE INDEX IF NOT EXISTS leave_by_class ON leave_requests(class_id, status);
CREATE INDEX IF NOT EXISTS leave_by_department ON leave_requests(department_id, applicant_role, status);
CREATE INDEX IF NOT EXISTS leave_by_role ON leave_requests(applicant_role, status, start_date, end_date);

CREATE TABLE IF NOT EXISTS student_attendance (
  id TEXT PRIMARY KEY,
  class_id TEXT NOT NULL REFERENCES classes(id) ON DELETE RESTRICT,
  department_id TEXT NOT NULL REFERENCES departments(id) ON DELETE RESTRICT,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  attendance_date TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('present', 'absent')),
  marked_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  marked_by_role TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (user_id, attendance_date)
);

CREATE TABLE IF NOT EXISTS teacher_attendance (
  id TEXT PRIMARY KEY,
  department_id TEXT NOT NULL REFERENCES departments(id) ON DELETE RESTRICT,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  attendance_date TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('present', 'absent')),
  marked_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (user_id, attendance_date)
);

CREATE TABLE IF NOT EXISTS hod_attendance (
  id TEXT PRIMARY KEY,
  department_id TEXT REFERENCES departments(id) ON DELETE SET NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  attendance_date TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('present', 'absent')),
  marked_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (user_id, attendance_date)
);

CREATE TABLE IF NOT EXISTS teachers (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  employee_id TEXT NOT NULL UNIQUE COLLATE NOCASE,
  designation TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS announcements (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  author_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  author_name TEXT NOT NULL,
  creator_role TEXT DEFAULT '',
  department_id TEXT REFERENCES departments(id) ON DELETE RESTRICT,
  target_type TEXT NOT NULL CHECK (target_type IN ('college', 'department', 'year', 'section', 'role')),
  target_department_id TEXT REFERENCES departments(id) ON DELETE RESTRICT,
  target_year TEXT CHECK (target_year IS NULL OR target_year IN ('1', '2', '3', '4')),
  target_section TEXT CHECK (target_section IS NULL OR target_section IN ('A', 'B', 'C')),
  target_role TEXT CHECK (target_role IS NULL OR target_role IN ('student', 'teacher', 'hod')),
  important INTEGER NOT NULL DEFAULT 0 CHECK (important IN (0, 1)),
  date TEXT NOT NULL,
  expiry_date TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS clubs (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  department_id TEXT REFERENCES departments(id) ON DELETE RESTRICT,
  category TEXT NOT NULL DEFAULT '',
  coordinator TEXT NOT NULL,
  description TEXT NOT NULL,
  activity_title TEXT NOT NULL,
  activity_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS club_members (
  id TEXT PRIMARY KEY,
  club_id TEXT NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'member',
  joined_at TEXT NOT NULL,
  UNIQUE (club_id, user_id)
);

CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  image TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT '',
  date TEXT NOT NULL,
  time TEXT NOT NULL,
  end_time TEXT NOT NULL DEFAULT '',
  registration_deadline TEXT NOT NULL DEFAULT '',
  venue TEXT NOT NULL,
  organizer TEXT NOT NULL,
  department_id TEXT REFERENCES departments(id) ON DELETE RESTRICT,
  club_id TEXT REFERENCES clubs(id) ON DELETE SET NULL,
  capacity INTEGER NOT NULL CHECK (capacity > 0),
  description TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'cancelled')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS event_registrations (
  id TEXT PRIMARY KEY,
  event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  student_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE (event_id, student_id)
);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  notification_type TEXT NOT NULL DEFAULT 'general',
  related_entity_type TEXT DEFAULT '',
  related_entity_id TEXT DEFAULT '',
  target_type TEXT NOT NULL CHECK (target_type IN ('college', 'department', 'year', 'section', 'role', 'user')),
  target_department_id TEXT REFERENCES departments(id) ON DELETE CASCADE,
  target_year TEXT,
  target_section TEXT,
  target_role TEXT,
  target_user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
  announcement_id TEXT REFERENCES announcements(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS notification_reads (
  notification_id TEXT NOT NULL REFERENCES notifications(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  read_at TEXT NOT NULL,
  PRIMARY KEY (notification_id, user_id)
);

CREATE TABLE IF NOT EXISTS notification_deletions (
  notification_id TEXT NOT NULL REFERENCES notifications(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  deleted_at TEXT NOT NULL,
  PRIMARY KEY (notification_id, user_id)
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  actor_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  actor_name TEXT NOT NULL,
  actor_role TEXT,
  department_id TEXT,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT,
  summary TEXT NOT NULL,
  details TEXT,
  ip_address TEXT,
  date TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS id_sequences (
  role TEXT PRIMARY KEY CHECK (role IN ('student', 'teacher', 'hod')),
  last_number INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS revoked_tokens (
  jti TEXT PRIMARY KEY,
  user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL,
  revoked_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
CREATE INDEX IF NOT EXISTS idx_users_department ON users(department_id);
CREATE INDEX IF NOT EXISTS idx_users_active ON users(active);
CREATE INDEX IF NOT EXISTS idx_students_dept_year_sec ON students(year, section);
CREATE INDEX IF NOT EXISTS idx_classes_dept_status ON classes(department_id, status);
CREATE INDEX IF NOT EXISTS idx_classes_advisor ON classes(advisor_id);
CREATE INDEX IF NOT EXISTS idx_classes_coadvisor ON classes(co_advisor_id);
CREATE INDEX IF NOT EXISTS idx_student_attendance_class_date ON student_attendance(class_id, attendance_date);
CREATE INDEX IF NOT EXISTS idx_student_attendance_dept_date ON student_attendance(department_id, attendance_date);
CREATE INDEX IF NOT EXISTS idx_student_attendance_user_date ON student_attendance(user_id, attendance_date);
CREATE INDEX IF NOT EXISTS idx_teacher_attendance_dept_date ON teacher_attendance(department_id, attendance_date);
CREATE INDEX IF NOT EXISTS idx_teacher_attendance_user_date ON teacher_attendance(user_id, attendance_date);
CREATE INDEX IF NOT EXISTS idx_hod_attendance_user_date ON hod_attendance(user_id, attendance_date);
CREATE INDEX IF NOT EXISTS idx_hod_attendance_date ON hod_attendance(attendance_date);
CREATE INDEX IF NOT EXISTS idx_announcements_dept ON announcements(department_id);
CREATE INDEX IF NOT EXISTS idx_announcements_author ON announcements(author_id);
CREATE INDEX IF NOT EXISTS idx_announcements_date ON announcements(date DESC);
CREATE INDEX IF NOT EXISTS idx_clubs_dept ON clubs(department_id);
CREATE INDEX IF NOT EXISTS idx_club_members_club ON club_members(club_id);
CREATE INDEX IF NOT EXISTS idx_club_members_user ON club_members(user_id);
CREATE INDEX IF NOT EXISTS idx_events_dept_date ON events(department_id, date);
CREATE INDEX IF NOT EXISTS idx_registrations_event ON event_registrations(event_id);
CREATE INDEX IF NOT EXISTS idx_registrations_student ON event_registrations(student_id);
CREATE INDEX IF NOT EXISTS idx_notifications_date ON notifications(date DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_announcement ON notifications(announcement_id);
CREATE INDEX IF NOT EXISTS idx_notification_reads_user ON notification_reads(user_id);
CREATE INDEX IF NOT EXISTS idx_notification_deletions_user ON notification_deletions(user_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_dept_date ON audit_logs(department_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor ON audit_logs(actor_id);
CREATE INDEX IF NOT EXISTS idx_revoked_tokens_expires ON revoked_tokens(expires_at);
CREATE INDEX IF NOT EXISTS idx_account_tokens_user_purpose ON account_tokens(user_id, purpose);
CREATE INDEX IF NOT EXISTS idx_account_tokens_expires ON account_tokens(expires_at);
`

const COLUMN_MIGRATIONS = [
  ['departments', 'description', "TEXT NOT NULL DEFAULT ''"],
  ['departments', 'status', "TEXT NOT NULL DEFAULT 'active'"],
  ['users', 'must_change_password', 'INTEGER NOT NULL DEFAULT 0'],
  ['users', 'account_status', "TEXT NOT NULL DEFAULT 'active'"],
  ['users', 'account_activated_at', 'TEXT'],
  ['users', 'password_changed_at', 'TEXT'],
  ['users', 'session_version', 'INTEGER NOT NULL DEFAULT 0'],
  ['students', 'class_id', 'TEXT REFERENCES classes(id) ON DELETE SET NULL'],
  ['announcements', 'creator_role', "TEXT DEFAULT ''"],
  ['announcements', 'expiry_date', "TEXT DEFAULT ''"],
  ['announcements', 'status', "TEXT NOT NULL DEFAULT 'active'"],
  ['clubs', 'category', "TEXT NOT NULL DEFAULT ''"],
  ['clubs', 'status', "TEXT NOT NULL DEFAULT 'active'"],
  ['events', 'category', "TEXT NOT NULL DEFAULT ''"],
  ['events', 'club_id', 'TEXT REFERENCES clubs(id) ON DELETE SET NULL'],
  ['events', 'end_time', "TEXT NOT NULL DEFAULT ''"],
  ['events', 'registration_deadline', "TEXT NOT NULL DEFAULT ''"],
  ['notifications', 'notification_type', "TEXT NOT NULL DEFAULT 'general'"],
  ['notifications', 'related_entity_type', "TEXT DEFAULT ''"],
  ['notifications', 'related_entity_id', "TEXT DEFAULT ''"],
]

function ensureColumns(db) {
  const existingCache = new Map()
  for (const [table, column, definition] of COLUMN_MIGRATIONS) {
    if (!existingCache.has(table)) {
      const cols = new Set(db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name))
      existingCache.set(table, cols)
    }
    const cols = existingCache.get(table)
    if (!cols.has(column)) {
      db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`)
      cols.add(column)
    }
  }
}

function applySchema(db) {
  db.transaction(() => {
    // Legacy tables may lack columns used by indexes. Add columns first.
    const indexes = SCHEMA_SQL.match(/CREATE (?:UNIQUE )?INDEX[^;]+;/g) || []
    db.exec(SCHEMA_SQL.replace(/CREATE (?:UNIQUE )?INDEX[^;]+;/g, ''))
    ensureColumns(db)
    db.exec(indexes.join('\n'))
    db.exec(ACADEMIC_SQL)
    db.exec(`
      CREATE INDEX IF NOT EXISTS idx_students_class ON students(class_id);
      CREATE TRIGGER IF NOT EXISTS invalidate_user_sessions
      AFTER UPDATE OF password_hash, active, account_status ON users
      WHEN NEW.password_hash IS NOT OLD.password_hash OR NEW.active IS NOT OLD.active
        OR NEW.account_status IS NOT OLD.account_status
      BEGIN
        UPDATE users SET session_version = session_version + 1 WHERE id = NEW.id;
      END;
      CREATE TRIGGER IF NOT EXISTS validate_department_hod_insert
      BEFORE INSERT ON departments WHEN NEW.hod_id IS NOT NULL
        AND NOT EXISTS (SELECT 1 FROM users WHERE id = NEW.hod_id AND role = 'hod')
      BEGIN SELECT RAISE(ABORT, 'Invalid department HOD reference'); END;
      CREATE TRIGGER IF NOT EXISTS validate_department_hod_update
      BEFORE UPDATE OF hod_id ON departments WHEN NEW.hod_id IS NOT NULL
        AND NOT EXISTS (SELECT 1 FROM users WHERE id = NEW.hod_id AND role = 'hod')
      BEGIN SELECT RAISE(ABORT, 'Invalid department HOD reference'); END;
      CREATE TRIGGER IF NOT EXISTS preserve_attendance_history
      BEFORE DELETE ON users WHEN EXISTS (SELECT 1 FROM student_attendance WHERE user_id = OLD.id)
        OR EXISTS (SELECT 1 FROM teacher_attendance WHERE user_id = OLD.id)
        OR EXISTS (SELECT 1 FROM hod_attendance WHERE user_id = OLD.id)
      BEGIN SELECT RAISE(ABORT, 'Attendance history must be retained. Deactivate this account instead.'); END;
      CREATE TRIGGER IF NOT EXISTS preserve_department_hod_reference
      BEFORE DELETE ON users WHEN EXISTS (SELECT 1 FROM departments WHERE hod_id = OLD.id)
      BEGIN SELECT RAISE(ABORT, 'Remove the department HOD assignment before deleting this account.'); END;
    `)
  }).immediate()
}

module.exports = { applySchema, SCHEMA_SQL, LEAVE_TYPES }
