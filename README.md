<div align="center">

# CampusConnect

<img src="assets/banner.svg" alt="CampusConnect Banner" width="100%" />

**A role-based college management and academic communication portal for Students, Teachers, HODs, and Administrators.**

[![React](https://img.shields.io/badge/React-19-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-7-646CFF?style=for-the-badge&logo=vite&logoColor=white)](https://vite.dev/)
[![Node.js](https://img.shields.io/badge/Node.js-22.24.0-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![Express](https://img.shields.io/badge/Express-4-000000?style=for-the-badge&logo=express&logoColor=white)](https://expressjs.com/)
[![SQLite](https://img.shields.io/badge/SQLite-better--sqlite3-003B57?style=for-the-badge&logo=sqlite&logoColor=white)](https://www.sqlite.org/)
[![JWT](https://img.shields.io/badge/Auth-JWT%20%2B%20bcrypt-000000?style=for-the-badge&logo=jsonwebtokens&logoColor=white)](https://jwt.io/)
[![Status](https://img.shields.io/badge/Status-Active%20Development-1f6f54?style=for-the-badge)](#remaining-development)

</div>

---

## Table of Contents

- [About](#about)
- [Features](#features)
- [Technology Stack](#technology-stack)
- [Architecture](#architecture)
- [Project Structure](#project-structure)
- [User Roles](#user-roles)
- [Installation](#installation)
- [Environment Setup](#environment-setup)
- [Running the Application](#running-the-application)
- [Database](#database)
- [API Documentation](#api-documentation)
- [Testing](#testing)
- [Remaining Development](#remaining-development)
- [Deployment](#deployment)

---

## About

CampusConnect unifies academic administration, department coordination, announcements, club activities, campus events, and user notifications into a single full-stack portal.

The application pairs a **React + Vite** single-page frontend with a **Node.js + Express** REST API backed by **SQLite (`better-sqlite3`)**. All four user roles authenticate through one unified login endpoint, while server-side middleware enforces JWT verification, token revocation, role-based access control (RBAC), and department-level isolation.

---

## Features

| Module | Summary | Status |
| --- | --- | --- |
| Unified Authentication | Single login for Student, Teacher, HOD, and Admin with JWT + `httpOnly` cookie | Implemented |
| Account Activation & Password Policy | Student single-use activation tokens, forced first-login password change, reset tokens | Implemented |
| Student & Teacher Management | Department-scoped CRUD, search, filtering, and pagination | Implemented |
| HOD & Department Management | Independent HOD creation, atomic department creation with HOD assignment | Implemented |
| Announcements | Audience-targeted notices (college, department, year, section, role) with priority & expiry | Implemented |
| Clubs & Events | College/department clubs with join/leave; events with capacity, deadlines, and cancellation | Implemented |
| Notifications & Audit Logs | Targeted notifications with unread count, read/delete actions, and administrative audit logs | Implemented |

<details>
<summary><strong>Student Features</strong></summary>

- **Dashboard:** Overview of visible announcements, upcoming events, registered events, club activities, and unread notifications.
- **Profile & Password Management:** View personal academic profile (Register Number, Department, Year, Section) and change own password with current-password verification.
- **Account Activation:** Set initial personal password via a single-use, time-limited cryptographic activation token on `/activate-account`.
- **Announcements:** View active college-wide, department, year, section, and student-role announcements.
- **Clubs & Events:** Browse eligible clubs, join/leave clubs, register for open events within capacity/deadlines, and cancel registrations.
- **Notifications:** View targeted notifications, track unread counts, mark individual/all notifications as read, and dismiss notifications.

</details>

<details>
<summary><strong>Teacher Features</strong></summary>

- **Dashboard:** Department student count, recent student additions, visible announcements, and department activity feed.
- **Student Management:** View, add, edit, and delete students within the teacher's assigned department.
- **Announcements:** Publish announcements targeted to their own department, year, section, or role; edit and delete their own announcements.
- **First-Login & Profile Security:** Forced password change on `/change-password` when created with a temporary password, plus self-service password updates from Profile.
- **Notifications:** View and manage department-relevant and role-specific notifications.

</details>

<details>
<summary><strong>HOD Features</strong></summary>

- **Department Dashboard:** Live department statistics (students, teachers, announcements, clubs, upcoming events) and year-wise student distribution chart.
- **Department People Management:** Full CRUD for students and teachers strictly within their assigned department, including student activation token reissuance.
- **Department Announcements:** Create, edit, and delete announcements across their department while viewing college-wide notices addressed to them.
- **Department Clubs & Events:** Create, edit, cancel, and delete department clubs and events, view event attendee lists, and trigger cancellation notifications.
- **First-Login & Profile Security:** Forced initial password update on first login and profile password management.

</details>

<details>
<summary><strong>Admin Features</strong></summary>

- **College-Wide Dashboard & Reports:** Live analytics charts (students/teachers by department, user distribution, event statistics) and CSV report export.
- **Department & HOD Management:** Create HODs independently, create departments with optional atomic HOD assignment (`Assign HOD`), replace or unassign HODs, and prevent deletion of departments with linked records.
- **College-Wide People & User Management:** Manage all students, teachers, and HODs; activate/deactivate user accounts; issue single-use password reset tokens.
- **College-Wide Content:** Create and manage college-wide or department-scoped announcements, clubs, and events.
- **Audit Logs & Settings:** View system-wide audit logs and manage administrator profile and password.

</details>

<details>
<summary><strong>Authentication and Security</strong></summary>

- **Password Hashing:** `bcrypt` hashing for all stored passwords; `password_hash` is never returned in API responses.
- **Strong Password Policy:** Enforces minimum 8 characters with uppercase, lowercase, numeric, and special characters plus confirmation matching.
- **JWT + Cookie Sessions:** Issues signed JWTs (`jti` claim) via `Authorization: Bearer` and `httpOnly` `cc_token` cookie; validates `GET /api/auth/me` on app boot.
- **Token Revocation:** `POST /api/auth/logout` and password changes revoke active `jti` entries in the `revoked_tokens` SQLite table.
- **Backend Authorization:** `authenticate`, `authorizeRoles`, and `assertDepartmentAccess` middleware enforce role and department boundaries on every protected route.
- **Input & HTTP Hardening:** `zod` schema validation, parameterized `better-sqlite3` queries, `helmet` headers, `cors` origin restriction, `Cache-Control: no-store`, and `express-rate-limit` on `/api` and `/api/auth/*`.

</details>

---

## Technology Stack

### Frontend

[![React](https://img.shields.io/badge/React-19.3-20232A?style=flat-square&logo=react&logoColor=61DAFB)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-7.3-646CFF?style=flat-square&logo=vite&logoColor=white)](https://vite.dev/)
[![JavaScript](https://img.shields.io/badge/JavaScript-ES2023-F7DF1E?style=flat-square&logo=javascript&logoColor=black)](https://developer.mozilla.org/en-US/docs/Web/JavaScript)
[![React Router](https://img.shields.io/badge/React_Router-7-CA4245?style=flat-square&logo=reactrouter&logoColor=white)](https://reactrouter.com/)
[![Axios](https://img.shields.io/badge/Axios-1.22-5A29E4?style=flat-square&logo=axios&logoColor=white)](https://axios-http.com/)
[![Chart.js](https://img.shields.io/badge/Chart.js-4.6-FF6384?style=flat-square&logo=chartdotjs&logoColor=white)](https://www.chartjs.org/)

### Backend

[![Node.js](https://img.shields.io/badge/Node.js-22.24.0-339933?style=flat-square&logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![Express.js](https://img.shields.io/badge/Express.js-4.21-000000?style=flat-square&logo=express&logoColor=white)](https://expressjs.com/)
[![Zod](https://img.shields.io/badge/Zod-3.24-3E67B1?style=flat-square&logo=zod&logoColor=white)](https://zod.dev/)
[![Helmet](https://img.shields.io/badge/Helmet-8.0-000000?style=flat-square)](https://helmetjs.github.io/)
[![Rate Limit](https://img.shields.io/badge/express--rate--limit-7.5-4B5563?style=flat-square)](https://express-rate-limit.mintlify.app/)

### Database

[![SQLite](https://img.shields.io/badge/SQLite-WAL%20Mode-003B57?style=flat-square&logo=sqlite&logoColor=white)](https://www.sqlite.org/)
[![better-sqlite3](https://img.shields.io/badge/better--sqlite3-13.2-0F766E?style=flat-square)](https://github.com/WiseLibs/better-sqlite3)

### Authentication

[![JWT](https://img.shields.io/badge/jsonwebtoken-9.0-000000?style=flat-square&logo=jsonwebtokens&logoColor=white)](https://github.com/auth0/node-jsonwebtoken)
[![bcrypt](https://img.shields.io/badge/bcrypt-5.1-1F2937?style=flat-square)](https://github.com/kelektiv/node.bcrypt.js)
[![cookie-parser](https://img.shields.io/badge/cookie--parser-1.4-4B5563?style=flat-square)](https://github.com/expressjs/cookie-parser)

### Development Tools

[![npm workspaces](https://img.shields.io/badge/npm-Workspaces-CB3837?style=flat-square&logo=npm&logoColor=white)](https://docs.npmjs.com/cli/using-npm/workspaces)
[![concurrently](https://img.shields.io/badge/concurrently-9.1-374151?style=flat-square)](https://github.com/open-cli-tools/concurrently)
[![dotenv](https://img.shields.io/badge/dotenv-16.4-ECD53F?style=flat-square&logo=dotenv&logoColor=black)](https://github.com/motdotla/dotenv)
[![Node Test Runner](https://img.shields.io/badge/node--test-Built--in-339933?style=flat-square&logo=nodedotjs&logoColor=white)](https://nodejs.org/api/test.html)

---

## Architecture

```mermaid
flowchart TD
    UI["React + Vite Frontend (http://localhost:5173)<br/>ProtectedRoute · AuthContext · DataContext · Axios"]
    API["REST API (/api)<br/>Bearer JWT & httpOnly Cookie"]
    MW["Express Middleware<br/>Helmet · CORS · Rate Limiter · Zod · Auth & Dept Scope"]
    ROUTES["Express Route Modules<br/>Auth · Students · Teachers · HODs · Departments<br/>Announcements · Clubs · Events · Notifications · Admin"]
    DB["SQLite Database (better-sqlite3)<br/>WAL Mode · Foreign Keys ON · Transactions"]

    UI -->|API Requests / Vite Proxy| API
    API --> MW
    MW --> ROUTES
    ROUTES -->|Parameterized SQL| DB
```

---

## Project Structure

<details>
<summary><strong>Click to expand repository directory tree</strong></summary>

```text
CampusConnect/
├── assets/                     # README SVG artwork (banner, divider, typing)
├── backend/
│   ├── src/
│   │   ├── config/             # Environment variable loading & validation (env.js)
│   │   ├── db/                 # SQLite connection, schema, initialization, seed data
│   │   ├── middleware/         # JWT auth, role/dept guards, Zod validation, rate limits, error handler
│   │   ├── routes/             # REST API route handlers (auth, students, teachers, hods, etc.)
│   │   ├── services/           # Shared business services (peopleService, tokenService)
│   │   ├── utils/              # Access, audit logging, dates, password policy, serializers
│   │   ├── app.js              # Express application setup
│   │   └── server.js           # HTTP server entrypoint
│   ├── data/                   # Runtime SQLite database directory (campusconnect.db)
│   ├── tests/                  # Automated backend API & security tests (api.test.js)
│   ├── uploads/                # Runtime upload directory
│   ├── .env.example            # Backend environment template
│   └── package.json            # Backend scripts and dependencies
├── frontend/
│   ├── public/images/          # Static SVG event and branding assets
│   ├── src/
│   │   ├── components/         # Reusable UI, ProtectedRoute, PasswordChangePanel, managers
│   │   ├── context/            # AuthContext (session verification) & DataContext (bootstrap state)
│   │   ├── data/               # Constants and static definitions
│   │   ├── layouts/            # DashboardLayout (sidebar, topbar, responsive drawer)
│   │   ├── pages/              # Role portals (student, teacher, hod, admin) & auth pages
│   │   ├── services/           # Axios client (api.js), authService, dataService, access helpers
│   │   └── styles/             # CSS variables, global, layout, and responsive stylesheets
│   ├── .env.example            # Frontend environment template
│   ├── package.json            # Frontend scripts and dependencies
│   └── vite.config.js          # Vite dev server and /api proxy configuration
├── .env.example                # Combined environment reference
├── .gitignore
├── .nvmrc                      # Node 22.24.0
├── package.json                # Private npm workspace and root scripts
├── package-lock.json           # Locked workspace dependency graph
└── README.md
```

- `backend/src/db/`: Manages SQLite WAL connection, schema creation, non-destructive column migrations, environment-driven admin bootstrap, and optional demo data seeding.
- `backend/src/routes/` & `backend/src/middleware/`: Implements all REST endpoints with JWT authentication, token revocation checks, Zod input validation, and role/department authorization.
- `frontend/src/`: Preserves the React + Vite portal UI connected to `/api` via `Axios`, `AuthContext`, `DataContext`, and `ProtectedRoute`.

</details>

---

## User Roles

| Capability | Student | Teacher | HOD | Admin |
| --- | --- | --- | --- | --- |
| Login ID Type | Register Number | Employee ID | Employee ID | Admin ID |
| View Own Profile & Change Password | Yes | Yes | Yes | Yes |
| Manage Students | No | Own Department | Own Department | All Departments |
| Manage Teachers | No | No | Own Department | All Departments |
| Manage HODs & Departments | No | No | No | All |
| Activate / Deactivate Accounts | No | No | No | All (except self) |
| Manage Announcements | View Targeted | Own / Dept Rules | Own Department | All |
| Manage Clubs & Events | View / Join / Register | View Dept | Own Department | All |
| Notifications | Own / Targeted | Own / Targeted | Own / Targeted | Own / Targeted |
| Dashboard Stats & Audit Logs | Own Stats | Dept Stats | Dept Stats & Logs | System Stats & Logs |

---

## Installation

### Prerequisites

- **Node.js `22.24.0`** (pinned in `.nvmrc`; package engines allow `^20.19.0 || ^22.12.0 || ^26.0.0`)
- **npm** (included with Node.js)

Verify your environment:

```bash
node -v
npm -v
```

### Install Dependencies

From the repository root, install dependencies for the root, `frontend`, and `backend` workspaces in one command:

```bash
git clone <repository-url>
cd CampusConnect
npm install
```

---

## Environment Setup

Create local `.env` files from the workspace templates before starting the application:

```bash
# macOS / Linux
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env

# Windows PowerShell
Copy-Item backend/.env.example backend/.env
Copy-Item frontend/.env.example frontend/.env
```

- **Backend (`backend/.env`):**
  - Required: `JWT_SECRET` (use a random secret of 32+ characters in production), `ADMIN_ID`, and `ADMIN_PASSWORD`.
  - Optional/defaults: `PORT=5000`, `NODE_ENV=development`, `CORS_ORIGIN=http://localhost:5173`, `DB_PATH=./data/campusconnect.db`, `JWT_EXPIRES_IN=8h`, `COOKIE_SECURE=false`, `BCRYPT_ROUNDS=10`.
  - Admin credentials are never exposed in frontend code or API responses.
- **Frontend (`frontend/.env`):**
  - API requests default to the same-origin `/api` path and use the Vite development proxy.
  - Optionally set `VITE_BACKEND_URL=http://127.0.0.1:5000` to override the development proxy target, or `VITE_API_URL` for a directly hosted API.

---

## Running the Application

Start both the **frontend** and **backend** together from the repository root with a single command:

```bash
npm run dev
```

The root launcher checks ports 5000–5099 and 5173–5199, selects the first available port in each range, and passes the selected backend URL directly to Vite. It never terminates an existing listener. It stops both child processes if either exits with an error.

| Service | URL |
| --- | --- |
| Frontend Application | `http://127.0.0.1:5173` by default |
| Backend REST API | `http://127.0.0.1:5000/api` by default |
| Backend Health Check | `http://127.0.0.1:5000/api/health` by default |

If a default port is occupied, the launcher chooses the next available port in its documented range and prints both selected URLs. Set `PORT` to choose the preferred backend port; Vite receives the selected backend URL automatically. When running Vite separately, set `VITE_BACKEND_URL` to that backend URL.

Other available root scripts (from `package.json`):

```bash
npm run frontend   # Start only the Vite frontend dev server
npm run backend    # Start only the Express backend in watch mode
npm run build      # Build the frontend production bundle
npm start          # Preview built frontend + start backend (run npm run build first)
```

---

## Database

CampusConnect uses **SQLite** via `better-sqlite3` (default file: `backend/data/campusconnect.db`) with `PRAGMA journal_mode = WAL` and `PRAGMA foreign_keys = ON`.

On backend startup, `backend/src/db/init.js` automatically:
1. Applies the schema and any missing column migrations non-destructively.
2. Removes expired entries from `revoked_tokens`.
3. Seeds the initial Administrator account from `ADMIN_ID` / `ADMIN_PASSWORD` if no admin exists.
4. Does not seed sample records; a new database contains only the environment-configured Admin account.

Manual backend database commands:

```bash
npm run init-db --workspace=backend   # Initialize/migrate schema and ensure admin exists
```

Student accounts created through the portal remain pending until the student enters their one-use activation token and chooses a password. Sample data seeding is disabled outside the automated test environment.

<details>
<summary><strong>Database Design — Tables and Relationships</strong></summary>

- `departments` (`id` PK, `code` UNIQUE, `name`, `description`, `hod_id` UNIQUE, `status`, `created_at`, `updated_at`)
- `users` (`id` PK, `login_id` UNIQUE, `password_hash`, `role`, `name`, `email`, `phone`, `department_id` FK -> `departments.id`, `designation`, `active`, `account_status`, `account_activated_at`, `must_change_password`, `password_changed_at`, `created_at`, `updated_at`)
- `students` (`user_id` PK/FK -> `users.id` ON DELETE CASCADE, `register_no` UNIQUE, `year`, `section`)
- `teachers` (`user_id` PK/FK -> `users.id` ON DELETE CASCADE, `employee_id` UNIQUE, `designation`)
- `account_tokens` (`id` PK, `user_id` FK -> `users.id`, `token_hash` UNIQUE, `purpose`, `expires_at`, `used_at`, `invalidated_at`, `created_by`, `created_at`)
- `announcements` (`id` PK, `title`, `description`, `author_id` FK -> `users.id`, `creator_role`, `department_id` FK, `target_*`, `important`, `date`, `expiry_date`, `status`)
- `clubs` (`id` PK, `name`, `department_id` FK -> `departments.id`, `category`, `coordinator`, `description`, `activity_title`, `activity_date`, `status`)
- `club_members` (`id` PK, `club_id` FK -> `clubs.id`, `user_id` FK -> `users.id`, `role`, `joined_at`, UNIQUE(`club_id`, `user_id`))
- `events` (`id` PK, `name`, `image`, `category`, `date`, `time`, `end_time`, `registration_deadline`, `venue`, `organizer`, `department_id` FK, `club_id` FK, `capacity`, `description`, `status`)
- `event_registrations` (`id` PK, `event_id` FK -> `events.id`, `student_id` FK -> `users.id`, `date`, UNIQUE(`event_id`, `student_id`))
- `notifications` (`id` PK, `title`, `message`, `notification_type`, `related_entity_type`, `related_entity_id`, `target_*`, `target_user_id` FK, `announcement_id` FK, `date`)
- `notification_reads` & `notification_deletions` (composite PK(`notification_id`, `user_id`))
- `audit_logs` (`id` PK, `actor_id` FK, `actor_name`, `actor_role`, `department_id`, `action`, `entity_type`, `entity_id`, `summary`, `ip_address`, `date`, `created_at`)
- `revoked_tokens` (`jti` PK, `user_id` FK -> `users.id`, `expires_at`, `revoked_at`)

</details>

---

## API Documentation

Base URL: `http://localhost:5000/api`  
Authentication: `Authorization: Bearer <jwt>` and/or `httpOnly` `cc_token` cookie.

<details>
<summary><strong>Click to expand REST API endpoints</strong></summary>

### Authentication
| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `POST` | `/auth/login` | Public (rate-limited) | Login with `{ loginId, password, remember? }` across all 4 roles |
| `POST` | `/auth/activate-account` | Public (rate-limited) | Activate pending student account `{ token, password, confirmPassword }` |
| `POST` | `/auth/reset-password` | Public (rate-limited) | Reset password via single-use token `{ token, password, confirmPassword }` |
| `POST` | `/auth/forgot-password` | Public (rate-limited) | Submit password reset request notification to administrators |
| `POST` | `/auth/logout` | Authenticated / Optional | Revoke JWT `jti` and clear `cc_token` cookie |
| `GET` | `/auth/me` | Authenticated | Return current authenticated user profile |
| `POST` | `/auth/change-password` | Authenticated | Verify current password, update password, and renew JWT |

### Bootstrap, Stats & Admin
| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `GET` | `/health` | Public | Server health status |
| `GET` | `/bootstrap` | Authenticated | Role- and department-scoped portal data snapshot |
| `GET` | `/dashboard/stats` | Authenticated | Role-specific live database statistics |
| `GET` | `/audit-logs` | Admin, HOD | Audit log entries (system-wide for Admin, department for HOD) |
| `GET` | `/admin/dashboard` | Admin | College-wide statistics including active/inactive user counts |
| `GET` | `/admin/users` | Admin | List all user accounts |
| `PUT` | `/admin/users/:id/status` | Admin | Activate or deactivate user (`{ active }`) |
| `POST` | `/admin/users/:id/reset-token` | Admin | Issue single-use password reset token |
| `GET` | `/admin/activity-logs` | Admin | System-wide audit logs |

### Students, Teachers, HODs, Users & Departments
| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `GET` / `POST` / `PUT` / `DELETE` | `/students` / `/students/:id` | Admin, HOD/Teacher (dept), Student (GET self) | Student CRUD with search, filtering, and pagination |
| `POST` | `/students/:id/activation-token` | Admin, HOD/Teacher (dept) | Reissue single-use activation token for pending student |
| `GET` / `POST` / `PUT` / `DELETE` | `/teachers` / `/teachers/:id` | Admin, HOD (dept), Teacher (GET self) | Teacher CRUD with search, filtering, and pagination |
| `GET` / `POST` / `PUT` / `DELETE` | `/hods` / `/hods/:id` | Admin, HOD (GET self) | HOD CRUD (`?eligibleFor=` / `?unassigned=true` supported) |
| `GET` / `POST` / `PUT` / `DELETE` | `/departments` / `/departments/:id` | Authenticated (GET) / Admin (write) | Department CRUD with atomic optional `hodId` assignment |
| `PUT` | `/departments/:id/hod` | Admin | Assign, replace, or remove department HOD |
| `GET` / `PATCH` | `/users` / `/users/:id` | Admin | List all users or toggle active status |
| `PUT` | `/admins/:id` | Admin (self) | Update administrator profile |

### Announcements, Clubs, Events & Notifications
| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `GET` / `POST` / `PUT` / `DELETE` | `/announcements` / `/my-feed` / `/:id` | Authenticated / Admin, HOD, Teacher | Targeted announcements with priority and expiry date |
| `GET` / `POST` / `PUT` / `DELETE` | `/clubs` / `/clubs/:id` | Authenticated / Admin, HOD | Club management (`/:id/join`, `/:id/leave`, `/:id/members`) |
| `GET` / `POST` / `PUT` / `DELETE` | `/events` / `/events/:id` | Authenticated / Admin, HOD | Event management (`/:id/cancel`, `/my-registrations`, `/:id/registrations`, `/:id/register`) |
| `GET` / `PUT` / `POST` / `DELETE` | `/notifications` | Authenticated | List, `/unread-count`, `/read`, `/:id/read`, `/read-all`, `/:id` |

</details>

---

## Testing

Run the backend test suite and frontend production build from the repository root:

```bash
npm test    # Runs backend tests (node --test tests/*.test.js)
npm run build   # Builds frontend production bundle via Vite
```

<details>
<summary><strong>Testing Details — Automated Suite Coverage</strong></summary>

The backend test suite in `backend/tests/api.test.js` runs against an isolated temporary SQLite database and covers:
- Environment-based Admin initialization and unified 4-role login
- Unauthenticated request rejection (`401`), `Cache-Control: no-store`, tampered JWT rejection, and JWT revocation on logout
- Teacher department scoping and announcement ownership restrictions
- HOD department isolation, event capacity enforcement, and cancellation notifications
- Admin user activation/deactivation, department deletion protection, and persistence across DB close/reopen
- Student pagination/filtering, club join/leave/duplicate checks, expired announcement filtering, event registration deadlines, and notification CRUD
- Single-use student activation tokens, expired/reused token rejection, forced first-login password changes, and token renewal
- Independent HOD creation, atomic department creation with `hodId` assignment, transaction rollback on conflict, and HOD replacement/removal

*Note: No lint script is currently configured in the root or workspace `package.json` files.*

</details>

---

## Remaining Development

### Implemented
- Full backend REST API with Express, SQLite (`better-sqlite3`), Zod validation, `bcrypt`, JWT + cookie auth, token revocation, and audit logging.
- Role-protected React frontend across Student, Teacher, HOD, and Admin portals connected to the live backend.
- Automated backend API and security test suite (`npm test`) and Vite production build (`npm run build`).

### Features Requiring Further Verification
- **Interactive End-to-End Browser Testing:** Full live browser click-through across all four dashboards, browser back-navigation after logout, and responsive layouts should be verified in a live browser session.
- **Token Delivery Channel:** Account activation and password reset tokens are currently displayed once in the management modal for manual sharing; email/SMS delivery is not integrated.
- **File Uploads:** `backend/uploads/` exists as a runtime directory, but file upload endpoints and production storage are not yet implemented.

<details>
<summary><strong>Planned Enhancements</strong></summary>

The following modules are planned for future releases and are not yet implemented in the current codebase:

- **Attendance Management:** Class-wise student attendance tracking and percentage reports.
- **Timetable Management:** Department and section schedule builder for faculty and students.
- **Assignment Management:** Faculty assignment publishing and student submission tracking.
- **Internal Marks Management:** Assessment mark entry, moderation, and student grade views.
- **Placement Management:** Campus drive listings, eligibility filtering, and student placement tracking.
- **AI College Assistant:** Conversational assistant for campus notices, schedules, and portal help.

</details>

---

## Deployment

1. **Build the Frontend:** Run `npm run build` to generate static assets in `frontend/dist/`. Host on a static host or reverse proxy with SPA fallback routing to `index.html`.
2. **Configure Production Environment Variables:**
   - Set `NODE_ENV=production`, a unique 32+ character `JWT_SECRET`, secure `ADMIN_ID` and `ADMIN_PASSWORD`, `COOKIE_SECURE=true` (over HTTPS), and `CORS_ORIGIN` set to the deployed frontend origin.
   - Set `VITE_USE_MOCK=false` and `VITE_API_URL` to the deployed backend API URL before building the frontend.
3. **Persist SQLite Storage:** Deploy the Node.js backend (`npm run start --workspace=backend`) on a host with persistent disk storage for `backend/data/campusconnect.db` (accounting for SQLite WAL `-wal` and `-shm` files during backups).
