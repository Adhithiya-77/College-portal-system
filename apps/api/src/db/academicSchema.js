// A pair of mandatory ranges makes a partial or third term impossible.
// A term is identified by (academic_year_id, term), including on historical rows.
const semester = `
  academic_year_id TEXT NOT NULL REFERENCES academic_years(id),
  term INTEGER NOT NULL CHECK (term IN (1,2)),
  study_year INTEGER NOT NULL CHECK (study_year IN (1,2,3,4)),
  semester INTEGER GENERATED ALWAYS AS (2 * study_year - 2 + term) STORED
`

const SUBJECT_TYPES = ['Theory', 'Practical', 'Theory with Practical', 'Elective', 'Project', 'Internship']

const ACADEMIC_SQL = `
CREATE TABLE IF NOT EXISTS academic_years (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE COLLATE NOCASE,
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  first_start TEXT NOT NULL,
  first_end TEXT NOT NULL,
  second_start TEXT NOT NULL,
  second_end TEXT NOT NULL,
  active_term INTEGER CHECK (active_term IN (1,2)),
  CHECK (start_date <= first_start AND first_start <= first_end AND first_end < second_start
         AND second_start <= second_end AND second_end <= end_date)
);
CREATE UNIQUE INDEX IF NOT EXISTS one_active_year ON academic_years((1)) WHERE active_term IS NOT NULL;

CREATE TABLE IF NOT EXISTS subjects (
  id TEXT PRIMARY KEY,
  department_id TEXT NOT NULL REFERENCES departments(id),
  code TEXT NOT NULL COLLATE NOCASE CHECK (length(trim(code)) > 0),
  name TEXT NOT NULL CHECK (length(trim(name)) > 0),
  credits REAL NOT NULL CHECK (credits >= 0),
  type TEXT NOT NULL CHECK (type IN ('${SUBJECT_TYPES.join("','")}')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','archived')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(department_id, code)
);

CREATE TABLE IF NOT EXISTS subject_offerings (
  id TEXT PRIMARY KEY,
  subject_id TEXT NOT NULL REFERENCES subjects(id),
  ${semester},
  created_at TEXT NOT NULL,
  -- Frozen catalogue details when the term becomes historical.
  snapshot TEXT,
  UNIQUE(subject_id, academic_year_id, semester)
);
CREATE INDEX IF NOT EXISTS offerings_by_term ON subject_offerings(academic_year_id, term, study_year);

CREATE TABLE IF NOT EXISTS faculty_assignments (
  id TEXT PRIMARY KEY,
  offering_id TEXT NOT NULL REFERENCES subject_offerings(id),
  teacher_id TEXT NOT NULL REFERENCES teachers(user_id),
  assigned_at TEXT NOT NULL,
  ended_at TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS one_faculty ON faculty_assignments(offering_id) WHERE ended_at IS NULL;
CREATE INDEX IF NOT EXISTS faculty_workload ON faculty_assignments(teacher_id, ended_at);
CREATE INDEX IF NOT EXISTS faculty_history ON faculty_assignments(offering_id, assigned_at);

CREATE TRIGGER IF NOT EXISTS end_ineligible_assignments
AFTER UPDATE OF active, account_status, department_id ON users
WHEN OLD.role = 'teacher' AND (NEW.active = 0 OR NEW.account_status <> 'active'
  OR NEW.department_id IS NOT OLD.department_id)
BEGIN
  UPDATE faculty_assignments SET ended_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
  WHERE teacher_id = NEW.id AND ended_at IS NULL
    AND offering_id IN (SELECT id FROM subject_offerings WHERE snapshot IS NULL);
END;

CREATE TABLE IF NOT EXISTS student_academic_records (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL REFERENCES students(user_id),
  department_id TEXT NOT NULL REFERENCES departments(id),
  ${semester},
  class_id TEXT REFERENCES classes(id),
  class_name TEXT,
  section TEXT NOT NULL CHECK (section IN ('A','B','C')),
  status TEXT NOT NULL CHECK (status IN ('active','completed','transferred','graduated')),
  created_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS one_current_record ON student_academic_records(student_id)
  WHERE status IN ('active','graduated');
CREATE INDEX IF NOT EXISTS academic_cohort ON student_academic_records(academic_year_id, term, department_id, study_year, status);
CREATE INDEX IF NOT EXISTS student_records ON student_academic_records(student_id, created_at);
CREATE INDEX IF NOT EXISTS class_records ON student_academic_records(class_id);

CREATE TABLE IF NOT EXISTS academic_progressions (
  id TEXT PRIMARY KEY,
  previous_id TEXT NOT NULL UNIQUE REFERENCES student_academic_records(id),
  next_id TEXT UNIQUE REFERENCES student_academic_records(id),
  type TEXT NOT NULL CHECK (type IN ('semester','year','graduation')),
  performed_by TEXT NOT NULL REFERENCES users(id),
  performed_at TEXT NOT NULL,
  CHECK ((type = 'graduation') = (next_id IS NULL))
);
`

module.exports = { ACADEMIC_SQL, SUBJECT_TYPES }
