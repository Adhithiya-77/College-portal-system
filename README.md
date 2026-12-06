# CampusConnect — College Management Portal

Full-stack college management portal with four roles (**Student**, **Teacher**, **HOD**, **Admin**), built with React + Vite on the frontend and Node.js + Express + SQLite (`better-sqlite3`) on the backend.

## Project Structure

```text
College-portal-system/
├── frontend/                  # Existing React + Vite frontend
│   ├── .env                   # Frontend API connection config (VITE_USE_MOCK=false)
│   ├── .env.example
│   └── src/
│       └── services/          # API client, authService, dataService
└── backend/                   # Express + SQLite REST API
    ├── .env                   # Backend runtime & initial admin configuration
    ├── .env.example
    ├── package.json
    ├── data/                  # SQLite database file (created on init)
    ├── tests/
    │   └── api.test.js        # Automated API, RBAC, and persistence test suite
    └── src/
        ├── app.js             # Express app, Helmet, CORS, rate limiting, routes
        ├── server.js          # Server entrypoint (initializes DB, starts HTTP server)
        ├── config/env.js      # Environment validation and defaults
        ├── db/
        │   ├── connection.js  # SQLite connection with WAL + foreign keys
        │   ├── schema.js      # Tables, constraints, and indexes
        │   ├── init.js        # Schema creation, auto-admin bootstrap, optional seeding
        │   └── seed.js        # Demo campus records (departments, users, clubs, events)
        ├── middleware/
        │   ├── auth.js        # JWT + revoked_tokens verification, RBAC, dept checks
        │   ├── errorHandler.js
        │   ├── rateLimit.js
        │   └── validate.js    # Zod request validation
        ├── routes/
        │   ├── authRoutes.js
        │   ├── studentRoutes.js
        │   ├── teacherRoutes.js
        │   ├── hodRoutes.js
        │   ├── departmentRoutes.js
        │   ├── userRoutes.js
        │   ├── announcementRoutes.js
        │   ├── clubRoutes.js
        │   ├── eventRoutes.js
        │   ├── notificationRoutes.js
        │   └── dashboardRoutes.js
        ├── services/
        │   └── peopleService.js
        └── utils/
            ├── access.js
            ├── audit.js
            ├── dates.js
            ├── errors.js
            ├── ids.js
            └── serializers.js
```

---

## Setup Instructions

### Prerequisites

- Node.js `>= 20.19.0` (tested on `v22.17.1`)
- npm

### 1. Backend Setup & Environment Configuration

```bash
cd College-portal-system/backend
npm install
```

Copy `.env.example` to `.env` (already pre-configured for local development) and update secrets before production use:

```env
PORT=5000
NODE_ENV=development
CORS_ORIGIN=http://localhost:5173

DB_PATH=./data/campusconnect.db
SEED_DEMO_DATA=true

JWT_SECRET=replace-with-a-long-random-secret-at-least-32-chars
JWT_EXPIRES_IN=8h
COOKIE_SECURE=false

ADMIN_ID=ADM001
ADMIN_PASSWORD=YourSecureAdminPassword
ADMIN_NAME=Ramesh Chandran
ADMIN_EMAIL=admin@campusconnect.edu
ADMIN_PHONE=9840012345
ADMIN_DESIGNATION=Portal Administrator

DEFAULT_USER_PASSWORD=Welcome@123
BCRYPT_ROUNDS=10
```

- **Initial Admin Account:** Automatically created during database initialization from `ADMIN_ID` and `ADMIN_PASSWORD` if no admin exists. Admin credentials are never exposed to the frontend.
- **New User Default Password:** When an Admin, HOD, or Teacher creates a Student/Teacher/HOD via the portal UI (which has no password input field), the backend assigns `DEFAULT_USER_PASSWORD` hashed with `bcrypt`.

### 2. Database Initialization

Initialize the SQLite schema, bootstrap the admin account, and (when `SEED_DEMO_DATA=true`) populate initial campus records:

```bash
cd College-portal-system/backend
npm run init-db
```

Running `npm run init-db` (or starting the server with `npm start`) is idempotent and preserves existing data.

### 3. Run the Backend Server

```bash
cd College-portal-system/backend
npm run dev     # or: npm start
```

Backend runs on `http://localhost:5000`. Health check: `GET http://localhost:5000/api/health`.

### 4. Frontend Setup & Run

Ensure `College-portal-system/frontend/.env` contains:

```env
VITE_USE_MOCK=false
VITE_API_URL=http://localhost:5000/api
```

Install and start Vite:

```bash
cd College-portal-system/frontend
npm install
npm run dev
```

Frontend runs on `http://localhost:5173`.

### 5. Running Tests

```bash
cd College-portal-system/backend
npm test
```

---

## Database Schema Summary

SQLite tables with `PRAGMA foreign_keys = ON`:

- `departments` (`id`, `code` UNIQUE, `name`, `description`, `hod_id` UNIQUE, `status`)
- `users` (`id`, `login_id` UNIQUE, `password_hash`, `role`, `name`, `email`, `phone`, `department_id` FK, `designation`, `active`, `account_status`, `account_activated_at`, `must_change_password`, `password_changed_at`, `created_at`, `updated_at`)
- `account_tokens` (`id`, `user_id` FK, `token_hash` UNIQUE, `purpose`, `expires_at`, `used_at`, `invalidated_at`, `created_by`, `created_at`)
- `students` (`user_id` PK/FK -> `users.id`, `register_no` UNIQUE, `year`, `section`)
- `teachers` (`user_id` PK/FK -> `users.id`, `employee_id` UNIQUE, `designation`)
- `announcements` (`id`, `title`, `description`, `author_id` FK, `creator_role`, `department_id` FK, `target_*`, `important`, `date`, `expiry_date`, `status`)
- `clubs` (`id`, `name`, `department_id` FK, `category`, `coordinator`, `description`, `activity_title`, `activity_date`, `status`)
- `club_members` (`id`, `club_id` FK, `user_id` FK, `role`, `joined_at`, UNIQUE(`club_id`, `user_id`))
- `events` (`id`, `name`, `image`, `category`, `date`, `time`, `end_time`, `registration_deadline`, `venue`, `organizer`, `department_id` FK, `club_id` FK, `capacity`, `description`, `status`)
- `event_registrations` (`id`, `event_id` FK, `student_id` FK, `date`, UNIQUE(`event_id`, `student_id`))
- `notifications` (`id`, `title`, `message`, `notification_type`, `related_entity_type`, `related_entity_id`, `target_*`, `target_user_id` FK, `announcement_id` FK, `date`)
- `notification_reads` (`notification_id` FK, `user_id` FK, `read_at`, PK(`notification_id`, `user_id`))
- `notification_deletions` (`notification_id` FK, `user_id` FK, `deleted_at`, PK(`notification_id`, `user_id`))
- `audit_logs` (`id`, `actor_id` FK, `actor_name`, `actor_role`, `department_id`, `action`, `entity_type`, `entity_id`, `summary`, `ip_address`, `date`, `created_at`)
- `revoked_tokens` (`jti` PK, `user_id` FK, `expires_at`, `revoked_at`)

---

## API Documentation

Base URL: `http://localhost:5000/api`  
Authentication: `Authorization: Bearer <jwt>` header and/or `httpOnly` `cc_token` cookie.

### Authentication
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/auth/login` | Public (rate-limited) | Login with `{ loginId, password, remember? }` for Student, Teacher, HOD, or Admin; auto-detects role |
| `POST` | `/auth/activate-account` | Public (rate-limited) | Activate pending Student account with `{ token, password, confirmPassword }` |
| `POST` | `/auth/reset-password` | Public (rate-limited) | Reset password using single-use reset token `{ token, password, confirmPassword }` |
| `POST` | `/auth/logout` | Authenticated/Optional | Revokes current JWT (`jti`) and clears `cc_token` cookie |
| `GET` | `/auth/me` | Authenticated | Returns current authenticated user profile |
| `POST` | `/auth/change-password` | Authenticated | Updates current user's password (`currentPassword`, `newPassword`, `confirmPassword`) and renews JWT |
| `POST` | `/auth/forgot-password` | Public (rate-limited) | Submits admin notification for a reset request without user enumeration |

### Bootstrap, Dashboard & Audit Logs
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/health` | Public | Server health status |
| `GET` | `/bootstrap` | Authenticated | Role- and department-scoped data snapshot for the frontend |
| `GET` | `/dashboard/stats` | Authenticated | Role-specific live statistics from SQLite |
| `GET` | `/audit-logs` | Admin, HOD | Audit log entries (college-wide for Admin, own department for HOD) |
| `GET` | `/admin/dashboard` | Admin | College-wide statistics including active/inactive user counts |
| `GET` | `/admin/users` | Admin | List all user accounts |
| `PUT` | `/admin/users/:id/status` | Admin | Activate or deactivate user (`{ active: boolean }`) |
| `GET` | `/admin/activity-logs` | Admin | System-wide audit logs |

### Students, Teachers, HODs, Users & Departments
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/students` | Admin, HOD, Teacher, Student (self) | List scoped students |
| `GET` | `/students/:id` | Admin, HOD/Teacher (dept), Student (self) | Get student details |
| `POST` | `/students` | Admin, HOD/Teacher (own dept) | Create student |
| `PUT` / `DELETE` | `/students/:id` | Admin, HOD/Teacher (own dept) | Update or delete student |
| `POST` | `/students/:id/activation-token` | Admin, HOD/Teacher (own dept) | Issue new single-use activation token for a pending student |
| `POST` | `/admin/users/:id/reset-token` | Admin | Issue single-use password reset token for a user |
| `GET` | `/teachers` | Admin, HOD (dept), Teacher (self) | List scoped teachers |
| `POST` | `/teachers` | Admin, HOD (own dept) | Create teacher |
| `PUT` | `/teachers/:id` | Admin, HOD (own dept) | Update teacher |
| `DELETE` | `/teachers/:id` | Admin, HOD (own dept) | Delete teacher |
| `GET` | `/hods` | Admin, HOD (self) | List HODs |
| `POST` / `PUT` / `DELETE` | `/hods` / `/hods/:id` | Admin | Create, update (reassign dept), or delete HOD |
| `GET` | `/departments` / `/departments/:id` | Authenticated | List or get departments |
| `POST` / `PUT` / `DELETE` | `/departments` / `/departments/:id` | Admin | Create, update (with HOD assignment), or delete empty department |
| `GET` | `/users` | Admin | List all user accounts |
| `PATCH` | `/users/:id` | Admin | Activate or deactivate user (`{ active: boolean }`) |
| `PUT` | `/admins/:id` | Admin (self) | Update own admin profile |

### Announcements, Clubs, Events & Notifications
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/announcements` / `/my-feed` / `/:id` | Authenticated | View active announcements addressed to user |
| `POST` | `/announcements` | Admin, HOD, Teacher | Publish announcement (dept-scoped for HOD/Teacher) & notify target audience |
| `PUT` / `DELETE` | `/announcements/:id` | Admin, HOD (dept), Teacher (own) | Edit or delete permitted announcements |
| `GET` | `/clubs` / `/:id` | Authenticated | View college-wide/department clubs |
| `POST` / `PUT` / `DELETE` | `/clubs` / `/clubs/:id` | Admin, HOD (own dept) | Manage clubs |
| `POST` | `/clubs/:id/join` | Student | Join an eligible club (prevents duplicates, sends confirmation notification) |
| `POST` | `/clubs/:id/leave` | Student | Leave a club |
| `GET` | `/clubs/:id/members` | Authenticated | View club members (anonymized for students) |
| `GET` | `/events` / `/:id` | Authenticated | View college-wide/department events |
| `GET` | `/events/my-registrations` | Student | List student's registered events |
| `POST` / `PUT` / `DELETE` | `/events` / `/events/:id` | Admin, HOD (own dept) | Manage events (enforces `capacity >= registrations` and notifications) |
| `PATCH` | `/events/:id/cancel` | Admin, HOD (own dept) | Cancel event and notify all registered students |
| `GET` | `/events/:id/registrations` | Admin, HOD (dept), Student | View registrations (or own status/count for Student) |
| `POST` / `DELETE` | `/events/:id/registrations` or `/register` | Student | Register for or cancel registration from an eligible open event |
| `GET` | `/notifications` | Authenticated | List notifications addressed to user |
| `GET` | `/notifications/unread-count` | Authenticated | Get unread notification count for current user |
| `POST` | `/notifications/read` | Authenticated | Mark one (`{ id }`) or all user notifications as read |
| `PUT` | `/notifications/:id/read` / `/read-all` | Authenticated | Mark one or all user notifications as read |
| `DELETE` | `/notifications/:id` | Authenticated | Delete or dismiss a notification for the current user |
