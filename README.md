<div align="center">

# CampusConnect

<img src="docs/assets/banner.svg" alt="CampusConnect Banner" width="100%" />

**A role-based college management and academic communication portal for Students, Teachers, HODs, and Administrators.**

**[Choose your role](#choose-your-role) · [Run locally](#installation) · [Explore leave](#leave-management) · [Browse the API](#api-documentation)**

[![React](https://img.shields.io/badge/React-19-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-7-646CFF?style=for-the-badge&logo=vite&logoColor=white)](https://vite.dev/)
[![Node.js](https://img.shields.io/badge/Node.js-22.24.0-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![Express](https://img.shields.io/badge/Express-4-000000?style=for-the-badge&logo=express&logoColor=white)](https://expressjs.com/)
[![SQLite](https://img.shields.io/badge/SQLite-better--sqlite3-003B57?style=for-the-badge&logo=sqlite&logoColor=white)](https://www.sqlite.org/)
[![JWT](https://img.shields.io/badge/Auth-JWT%20%2B%20bcrypt-000000?style=for-the-badge&logo=jsonwebtokens&logoColor=white)](https://jwt.io/)
[![Status](https://img.shields.io/badge/Status-Deployment%20Prepared-1f6f54?style=for-the-badge)](#remaining-development)

<img src="docs/assets/divider.svg" alt="" width="100%" />

</div>

## Table of Contents

| I want to… | Jump to |
| --- | --- |
| Explore the portal | [About](#about) · [Role guides](#choose-your-role) · [Features](#features) · [Compare permissions](#user-roles) |
| Use CampusConnect | [Accounts and login IDs](#account-creation-and-login-ids) · [Academics](#academic-management) · [Leave and attendance](#leave-management) |
| Get it running | [Install](#installation) → [Configure](#environment-setup) → [Start and verify](#running-the-application) |
| Read the code | [Technology stack](#technology-stack) · [Architecture](#architecture) · [Project structure](#project-structure) · [Database](#database) |
| Work on the project | [API reference](#api-documentation) · [Testing](#testing) · [Roadmap](#remaining-development) · [Deployment](#deployment) |

---

## About

CampusConnect unifies academic administration, department coordination, announcements, club activities, campus events, and user notifications into a single full-stack portal.

The application pairs a **React + Vite** single-page frontend with a **Node.js + Express** REST API backed by **SQLite (`better-sqlite3`)**. All four user roles authenticate through one unified login endpoint, while server-side middleware enforces JWT verification, token revocation, role-based access control (RBAC), and department-level isolation.

---

## Choose your role

Expand a role to find your first sign-in steps, common tasks and dashboard code. [Compare all four roles](#user-roles).

<details>
<summary><strong>🎓 Student</strong> · Activate your account, find subjects and track leave</summary>

Use your [activation link](#account-creation-and-login-ids) to set a password, then sign in with your register number.

[Find your semester](#semester-allocation) · [Apply for leave](#leave-management) · [Student dashboard](apps/web/src/pages/student/StudentDashboard.jsx)

- **Leave Management** lets you apply, read the reviewer's remarks and withdraw a pending request. **My Attendance** shows recorded days with approved leave or On Duty.
- **My Academics** shows the student's own allocation, subjects, credits, faculty and previous academic records.
- **Dashboard:** Overview of visible announcements, upcoming events, registered events, club activities, and unread notifications.
- **Profile & Password Management:** View personal academic profile (Register Number, Department, Year, Section) and change own password with current-password verification.
- **Account Activation:** Set initial personal password via a single-use, time-limited cryptographic activation token on `/activate-account`.
- **Announcements:** View active college-wide, department, year, section, and student-role announcements.
- **Clubs & Events:** Browse eligible clubs, join/leave clubs, register for open events within capacity/deadlines, and cancel registrations.
- **Notifications:** View targeted notifications, track unread counts, mark individual/all notifications as read, and dismiss notifications.

</details>

<details>
<summary><strong>📚 Teacher</strong> · Find your roster, mark attendance and review student leave</summary>

Use the exact case of your faculty ID for your [first sign-in](#account-creation-and-login-ids). Set a personal password when prompted.

[Find assigned subjects](#academic-workflow) · [Review leave](#leave-management) · [Teacher dashboard](apps/web/src/pages/teacher/TeacherDashboard.jsx)

- **My Leave** sends personal requests to your HOD. Class Advisors and Co-Advisors can open **Student Leave Requests** and mark attendance in **My Class & Attendance**.
- **My Subjects** lists assigned offerings, applicable sections, student counts and rosters. Class advisor and attendance permissions are independent.
- **Dashboard:** Department student count, recent student additions, visible announcements, and department activity feed.
- **Student Management:** View, add, edit, and delete students within the teacher's assigned department.
- **Announcements:** Publish announcements targeted to their own department, year, section, or role; edit and delete their own announcements.
- **First-Login & Profile Security:** Forced password change on `/change-password` when created with a temporary password, plus self-service password updates from Profile.
- **Notifications:** View and manage department-relevant and role-specific notifications.

</details>

<details>
<summary><strong>🏛️ HOD</strong> · Assign faculty, review teacher leave and check attendance</summary>

Start with your [HOD ID](#account-creation-and-login-ids). After signing in, check that the Admin has assigned you to the correct department.

[Offer a subject](#academic-workflow) · [Check review permissions](#leave-management) · [HOD dashboard](apps/web/src/pages/hod/HodDashboard.jsx)

- **Teacher Leave Requests** lets you review department teachers. **Student Leave Records** is read-only. Your own applications go to the Admin.
- **Subject Management** lets the HOD maintain a reusable department catalogue, offer subjects, filter assignments, change faculty and review workload and history.
- **Department Dashboard:** Live department statistics (students, teachers, announcements, clubs, upcoming events) and year-wise student distribution chart.
- **Department People Management:** Full CRUD for students and teachers strictly within their assigned department, including student activation token reissuance.
- **Department Announcements:** Create, edit, and delete announcements across their department while viewing college-wide notices addressed to them.
- **Department Clubs & Events:** Create, edit, cancel, and delete department clubs and events, view event attendee lists, and trigger cancellation notifications.
- **First-Login & Profile Security:** Forced initial password update on first login and profile password management.

</details>

<details>
<summary><strong>⚙️ Admin</strong> · Set up departments, manage the calendar and review HOD leave</summary>

On a new installation, sign in with the [configured Admin account](#environment-setup). Create departments and assign HODs before setting up classes.

[Create accounts](#account-creation-and-login-ids) · [Set up the calendar](#academic-calendar-validation) · [Admin dashboard](apps/web/src/pages/admin/AdminDashboard.jsx)

- **HOD Leave Requests** lets you approve or reject HOD applications. **College Leave Overview** provides a [read-only view across roles](#leave-management).
- **Academic Management** provides calendar setup, term activation, semester counts, progression and graduation controls, academic history and read-only department assignments.
- **College-Wide Dashboard & Reports:** Live analytics charts (students/teachers by department, user distribution, event statistics) and CSV report export.
- **Department & HOD Management:** Create HODs independently, create departments with optional atomic HOD assignment (`Assign HOD`), replace or unassign HODs, and prevent deletion of departments with linked records.
- **College-Wide People & User Management:** Manage all students, teachers, and HODs; activate/deactivate user accounts; issue single-use password reset tokens.
- **College-Wide Content:** Create and manage college-wide or department-scoped announcements, clubs, and events.
- **Audit Logs & Settings:** View system-wide audit logs and manage administrator profile and password.

</details>

---

## Features

| Module | Summary | Status |
| --- | --- | --- |
| [Unified Authentication](#auth-api) | Single login for Student, Teacher, HOD, and Admin with JWT + `httpOnly` cookie | Implemented |
| [Manual Account IDs](#account-creation-and-login-ids) | Official student register numbers, faculty IDs and HOD IDs with cross-role duplicate checks | Implemented |
| [Account Activation & Password Policy](#auth-api) | Student single-use activation tokens, forced first-login password change, reset tokens | Implemented |
| [Student & Teacher Management](#people-api) | Department-scoped CRUD, search, filtering, and pagination | Implemented |
| [Academic Management](#academic-management) | Two-term calendars, semester allocation, progression previews, exclusions, graduation and history | Implemented |
| [Subjects & Faculty](#academic-workflow) | Department catalogues, semester offerings, shared faculty across sections, workload and student rosters | Implemented |
| [Classes & Attendance](#attendance-api) | Class advisors and co-advisors, class attendance, staff attendance and reports | Implemented |
| [Leave Management](#leave-management) | Personal applications, single-step reviews, notifications, leave and OD indicators in attendance | Implemented |
| [HOD & Department Management](#people-api) | Independent HOD creation, atomic department creation with HOD assignment | Implemented |
| [Announcements](#campus-api) | Audience-targeted notices (college, department, year, section, role) with priority & expiry | Implemented |
| [Clubs & Events](#campus-api) | College/department clubs with join/leave; events with capacity, deadlines, and cancellation | Implemented |
| [Notifications & Audit Logs](#api-documentation) | Targeted notifications with unread count, read/delete actions, and administrative audit logs | Implemented |

<details>
<summary><strong>Authentication and Security</strong></summary>

- **Password Hashing:** `bcrypt` hashing for all stored passwords; `password_hash` is never returned in API responses.
- **Strong Password Policy:** Enforces minimum 8 characters with uppercase, lowercase, numeric, and special characters plus confirmation matching.
- **JWT + Cookie Sessions:** Issues signed JWTs (`jti` claim) via `Authorization: Bearer` and `httpOnly` `cc_token` cookie; validates `GET /api/auth/me` on app boot.
- **Token Revocation:** `POST /api/auth/logout` and password changes revoke active `jti` entries in the `revoked_tokens` SQLite table.
- **Backend Authorization:** `authenticate`, `authorizeRoles`, and `assertDepartmentAccess` middleware enforce role and department boundaries on every protected route.
- **Input & HTTP Hardening:** `zod` schema validation, parameterized `better-sqlite3` queries, `helmet` headers, `cors` origin restriction, `Cache-Control: no-store`, and `express-rate-limit` on `/api` and `/api/auth/*`.

</details>

[↑ Contents](#table-of-contents)

---

## Academic Management

[Set up the calendar](#academic-calendar-validation) · [Look up a semester](#semester-allocation) · [Advance a cohort](#progression-and-history) · [Academic API](#academic-api)

### Academic Workflow

1. The **Admin** opens **Academic Management → Calendar**, adds an academic year with both term ranges and activates the appropriate term. Year ranges cannot overlap. Term dates must fall inside the year, with First Term ending before Second Term begins.
2. The **HOD** uses **Subject Management → Add subject** to create a department catalogue entry. Codes are unique within a department. **Offer subject** links an entry to an academic year, year of study and valid semester. Archiving stops new offerings while retaining existing ones.
3. The **HOD** can leave an offering unassigned or choose one active department teacher for every section. Replacing or removing faculty requires confirmation. Assignment history remains available under **Details**. Workload counts offerings once across all sections.
4. **Teachers** open **My Subjects** to see their classes and rosters. A subject assignment does not grant advisor privileges.
5. **Students** open **My Academics** to see their own class, semester, subjects and faculty. Subjects match department, academic year and semester automatically. Electives appear alongside other subjects without separate registration.
6. The **Admin** reviews **Progression**, excludes students who should stay in place, verifies the target classes and confirms the move. **History** shows earlier allocations and who performed each progression.

### Academic calendar validation

Both the form and the API enforce the following order.

`Year start ≤ First Term start ≤ First Term end < Second Term start ≤ Second Term end ≤ Year end`

Date picker limits update when an admin changes a date. The form highlights invalid dates, explains the issue below the affected field and keeps the entered values. The first and second terms cannot share a day. A gap between terms is allowed.

After choosing the year boundaries, **Auto-fill Term Dates** can split the inclusive range into two nearly equal periods. Clicking it replaces the four term dates. The admin can adjust them before saving. Auto-fill is unavailable once First Term is closed.

### Semester allocation

| Year of study | First Term | Second Term |
| --- | --- | --- |
| 1 | Semester 1 | Semester 2 |
| 2 | Semester 3 | Semester 4 |
| 3 | Semester 5 | Semester 6 |
| 4 | Semester 7 | Semester 8 |

The college has one active year and term at a time. Semester numbers use `2 × year of study − 2 + term number`. The first activation allocates existing students using their recorded year and section. Students added later enter the active term. Changing the calendar leaves existing allocations in place. The overview counts enabled students allocated to the active term.

### Progression and history

- **First Term → Second Term** keeps the year of study and section. **Second Term → next configured year's First Term** advances Years 1–3. Fourth-year students require a separate graduation confirmation. Dates never trigger promotion or graduation.
- The preview checks for exactly one active destination class in the same department and section. Resolve missing or ambiguous classes in Class Management or exclude the affected students. Inactive students stay in place. Select an earlier cohort to revisit exclusions.
- Confirmation rechecks the preview inside a SQLite write transaction. A changed roster or destination requires a new preview. Successful progression advances the calendar if needed. Earlier terms stay closed, and catching up an older cohort cannot rewind the calendar.
- Student Management shows the semester or graduation status. Once allocated, students change year through Admin progression. Deactivate accounts with academic records to preserve history. Graduates retain their final record and leave active class rosters.

---

## Leave Management

Open **Leave Management** in your sidebar. Students, Teachers and HODs can apply, search their history, read decisions and withdraw pending requests. Student history is private to the applicant and authorized staff.

| Applicant | Who can decide | Other visibility |
| --- | --- | --- |
| Student | Either the current Class Advisor or Co-Advisor | Department HOD and Admin have read-only access |
| Teacher | The HOD assigned to the teacher's department | Admin has read-only access |
| HOD | Admin | The applicant can track the decision in personal history |

<details>
<summary><strong>How do I apply or withdraw?</strong></summary>

1. Choose **Apply for Leave**. CampusConnect uses your signed-in account and academic or department assignment.
2. Choose **Medical Leave**, **Personal Leave**, **Emergency Leave**, **On Duty (OD)** or **Other**. Enter both dates and your reason.
3. Check the calendar day count. Friday through Monday counts as four days, including the weekend. A single date counts as one day.
4. Select **Submit**. An active reviewer must be assigned. Pending and approved dates cannot overlap another application.

To correct a pending application, open **My Leave History**, select **Withdraw**, confirm, then submit the corrected dates.

</details>

<details>
<summary><strong>What happens when two advisors review the same request?</strong></summary>

Only the first valid decision or withdrawal succeeds. SQLite transactions protect the overlap check and the change from Pending to a final status.

```mermaid
flowchart LR
    P([Pending]) -->|Reviewer approves| A([Approved])
    P -->|Reviewer gives a reason| R([Rejected])
    P -->|Applicant withdraws| W([Withdrawn])
    classDef pending fill:#fef3c7,stroke:#a16207,color:#713f12
    classDef approved fill:#dcfce7,stroke:#15803d,color:#14532d
    classDef rejected fill:#fee2e2,stroke:#b91c1c,color:#7f1d1d
    classDef withdrawn fill:#f1f5f9,stroke:#64748b,color:#334155
    class P pending
    class A approved
    class R rejected
    class W withdrawn
```

Select **Review** to check the applicant, dates, duration and reason. Approval remarks are optional. Rejection requires remarks. Reviewers cannot decide their own requests.

The notification panel alerts eligible reviewers on submission and withdrawal, and the applicant on approval or rejection. Pending reviews follow current assignments. Closed records retain the original filing details and the class or department that handled the decision.

</details>

<details>
<summary><strong>Who is on approved leave on a specific day?</strong></summary>

Set **From** and **To** to the same day and select **Approved**. This includes requests that started earlier and still cover that day. Select **On Duty (OD)** to narrow the results to OD.

Assigned teachers can filter by class. HODs can filter by teacher and view department student records separately. Admins can filter **College Leave Overview** by department and role. The summary cards follow the filters. **Total Applications** includes withdrawn requests when they match.

</details>

<details>
<summary><strong>Does approval change attendance or the percentage?</strong></summary>

Approvals never create or overwrite attendance. **Approved Leave** and **On Duty** appear beside names on student, teacher and HOD rosters. Both require an explicit Present or Absent choice. **Mark All Present** skips flagged people. If an approval arrives while the form is open, submitting a default mark prompts a fresh review.

Only recorded days count in the separate leave and OD totals. The percentage remains present days divided by recorded working days. Pending, rejected and withdrawn requests have no effect.

</details>

[Leave page](apps/web/src/pages/LeaveManagement.jsx) · [Approval rules](apps/api/src/services/leaveService.js) · [Leave API](#leave-management-api) · [Attendance API](#attendance-api) · [Tests](apps/api/tests/leave.test.js)

[↑ Contents](#table-of-contents)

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
[![Zod](https://img.shields.io/badge/Zod-4.6-3E67B1?style=flat-square&logo=zod&logoColor=white)](https://zod.dev/)
[![Helmet](https://img.shields.io/badge/Helmet-8.0-000000?style=flat-square)](https://helmetjs.github.io/)
[![Rate Limit](https://img.shields.io/badge/express--rate--limit-7.5-4B5563?style=flat-square)](https://express-rate-limit.mintlify.app/)

### Database libraries

[![SQLite](https://img.shields.io/badge/SQLite-WAL%20Mode-003B57?style=flat-square&logo=sqlite&logoColor=white)](https://www.sqlite.org/)
[![better-sqlite3](https://img.shields.io/badge/better--sqlite3-13.2-0F766E?style=flat-square)](https://github.com/WiseLibs/better-sqlite3)

### Authentication

[![JWT](https://img.shields.io/badge/jsonwebtoken-9.0-000000?style=flat-square&logo=jsonwebtokens&logoColor=white)](https://github.com/auth0/node-jsonwebtoken)
[![bcrypt](https://img.shields.io/badge/bcrypt-6.0-1F2937?style=flat-square)](https://github.com/kelektiv/node.bcrypt.js)
[![cookie-parser](https://img.shields.io/badge/cookie--parser-1.4-4B5563?style=flat-square)](https://github.com/expressjs/cookie-parser)

### Development Tools

[![npm workspaces](https://img.shields.io/badge/npm-Workspaces-CB3837?style=flat-square&logo=npm&logoColor=white)](https://docs.npmjs.com/cli/using-npm/workspaces)
[![concurrently](https://img.shields.io/badge/concurrently-9.1-374151?style=flat-square)](https://github.com/open-cli-tools/concurrently)
[![dotenv](https://img.shields.io/badge/dotenv-16.4-ECD53F?style=flat-square&logo=dotenv&logoColor=black)](https://github.com/motdotla/dotenv)
[![Node Test Runner](https://img.shields.io/badge/node--test-Built--in-339933?style=flat-square&logo=nodedotjs&logoColor=white)](https://nodejs.org/api/test.html)

---

## Architecture

The browser sends requests to `/api` on the portal origin. Vite proxies them in development. In production, Vercel serves the React build and forwards API requests to a persistent Express host. A single-host deployment can also serve both the API and `apps/web/dist` from Express. Deep React routes return `index.html`, and the API sends `Cache-Control: no-store`.

```mermaid
flowchart TD
    UI["React + Vite Frontend (http://localhost:5173)<br/>ProtectedRoute · AuthContext · DataContext · Axios"]
    API["REST API (/api)<br/>Bearer JWT & httpOnly Cookie"]
    MW["Express Middleware<br/>Helmet · CORS · Rate Limiter · Zod · Auth & Dept Scope"]
    ROUTES["Express Route Modules<br/>Auth · Students · Teachers · HODs · Departments<br/>Academics · Classes · Attendance · Leave · Admin<br/>Announcements · Clubs · Events · Notifications"]
    DB["SQLite Database (better-sqlite3)<br/>WAL Mode · Foreign Keys ON · Transactions"]

    UI -->|Vite proxy or Vercel rewrite| API
    API --> MW
    MW --> ROUTES
    ROUTES -->|Parameterized SQL| DB
```

---

## Project Structure

| Follow a request | Open the implementation |
| --- | --- |
| 1. Pick a portal | [Student](apps/web/src/pages/student/routes.jsx) · [Teacher](apps/web/src/pages/teacher/routes.jsx) · [HOD](apps/web/src/pages/hod/routes.jsx) · [Admin](apps/web/src/pages/admin/routes.jsx) |
| 2. Send a request | [Data service](apps/web/src/services/dataService.js) → [Axios client](apps/web/src/services/api.js) → [Vite proxy](apps/web/vite.config.js) or [Vercel rewrites](apps/web/vercel.mjs) |
| 3. Check permissions | [Express app](apps/api/src/app.js) → [Authentication](apps/api/src/middleware/auth.js) → [Routes](apps/api/src/routes/) |
| 4. Read or write records | [Services](apps/api/src/services/) → [SQLite connection](apps/api/src/db/connection.js) · [Schema](apps/api/src/db/schema.js) · [Academic schema](apps/api/src/db/academicSchema.js) |

<details>
<summary><strong>Click to expand repository directory tree</strong></summary>

```text
CampusConnect/
├── apps/
│   ├── api/                         # campusconnect-backend
│   │   ├── src/
│   │   │   ├── app.js, server.js    # Express setup and HTTP lifecycle
│   │   │   ├── config/, middleware/ # Environment, authentication, validation
│   │   │   ├── routes/, services/   # REST endpoints and business rules
│   │   │   ├── db/, utils/          # SQLite schemas, initialization and backup
│   │   ├── tests/                   # Isolated API, academic, leave and security tests
│   │   ├── data/                    # Local database, WAL and backups (ignored)
│   │   ├── uploads/                 # Local upload storage
│   │   └── .env.example, package.json
│   └── web/                         # campusconnect-frontend
│       ├── public/images/           # Campus photos, branding and event artwork
│       ├── src/
│       │   ├── App.jsx, main.jsx    # Router and application providers
│       │   ├── features/auth/       # Sign-in, activation, recovery, session and guards
│       │   ├── pages/               # Role portals and shared pages
│       │   ├── components/, layouts/, styles/
│       │   ├── context/, services/  # Portal state, Axios and data access
│       │   └── data/, utils/        # Constants and academic calendar helpers
│       ├── .env.example, package.json
│       ├── index.html, vite.config.js
│       └── vercel.mjs               # Vite build settings and rewrites
├── docs/                            # README artwork, systemd example and historical report
├── scripts/                         # Development, production and startup checks
├── .gitignore, .vercelignore, .nvmrc
├── package.json, package-lock.json  # npm workspaces and shared lockfile
└── README.md
```

The API resolves `DB_PATH` from its own workspace. The default local file is `apps/api/data/campusconnect.db`. The backend [academic tests](apps/api/tests/academics.test.js) also check the web calendar helper.

</details>

[↑ Contents](#table-of-contents)

---

## User Roles

| Capability | Student | Teacher | HOD | Admin |
| --- | --- | --- | --- | --- |
| Login ID Type | Student Register Number | Faculty ID | HOD ID | Admin ID |
| View Own Profile & Change Password | Yes | Yes | Yes | Yes |
| Manage Students | No | Own Department | Own Department | All Departments |
| Academic Calendar & Progression | Own allocation | Assigned subjects | View calendar | Manage |
| Subjects & Faculty | Own subjects | Own assignments and rosters | Manage own department | Read all departments |
| Leave Management | Own leave | Own leave and assigned classes | Own leave, teacher reviews and student records in department | HOD reviews and college overview |
| Manage Teachers | No | No | Own Department | All Departments |
| Manage HODs & Departments | No | No | No | All |
| Activate / Deactivate Accounts | No | No | No | All (except self) |
| Manage Announcements | View Targeted | Own / Dept Rules | Own Department | All |
| Manage Clubs & Events | View / Join / Register | View Dept | Own Department | All |
| Notifications | Own / Targeted | Own / Targeted | Own / Targeted | Own / Targeted |
| Dashboard Stats & Audit Logs | Own Stats | Dept Stats | Dept Stats & Logs | System Stats & Logs |

---

## Account Creation and Login IDs

Enter the official identifier when creating an account. Check the spelling and leading zeros before saving. Login IDs are read-only after creation, and existing accounts retain their identifiers.

| Form | Required field | API field | Who can create |
| --- | --- | --- | --- |
| Add Student | Student Register Number | `registerNo` | Admin, HOD or Teacher within existing department permissions |
| Add Teacher | Faculty ID | `employeeId` | Admin or the department HOD |
| Add HOD | HOD ID | `employeeId` | Admin |

- Send IDs as strings, including numeric register numbers. The portal trims surrounding whitespace and preserves leading zeros and letter case. IDs can contain up to 20 letters, digits and hyphens, with at least one letter or digit. No role prefix is required.
- All roles share a case-insensitive login ID check, including Admin. A duplicate or missing ID produces an error beside the field. The account's stored role determines access.
- **Students** receive a single-use activation token or link. Open `/activate-account`, set a personal password and sign in with the assigned register number. Authorized staff can reissue a token while the account is pending.
- **Teachers and HODs** use their assigned ID as the initial password, matching its saved case. The first sign-in requires a password change. The Admin can create an HOD independently and assign them later in Department Management.
- **Admins** continue to use their existing credentials. Internal user keys remain separate from login IDs and continue to link classes, faculty assignments, academic records and attendance.

[↑ Contents](#table-of-contents)

### Authentication security

Student activation tokens expire after 24 hours; password-reset tokens expire after two hours. Only token hashes are stored, reissue invalidates earlier tokens, and consumption is single use. Mandatory staff password changes are enforced on every protected API before dashboard data is accessible. Passwords require at least eight characters, uppercase, lowercase, a digit and a special character, with a maximum of 72 UTF-8 bytes to avoid bcrypt truncation.

JWT sessions expire according to `JWT_EXPIRES_IN` (default eight hours). Remembered cookies use the same lifetime. Online logout revokes the presented session; password changes/resets and account deactivation revoke all earlier sessions. React verifies sessions with the backend and clears stale data when accounts change.

**Predictable staff initial passwords remain a risk:** knowing an ID lets someone attempt the first password change before the intended teacher/HOD. Mandatory changes protect dashboard access but cannot establish the first claimant’s identity. Distribute IDs privately, verify the recipient, complete onboarding promptly, and restrict network access during onboarding where practical. The retained policy is not suitable for unattended public account provisioning. Login attempts are limited by IP and account, and password-change attempts are also limited. Rate-limit counters are held in one process and reset on restart.

The existing browser bearer-token storage remains; an XSS vulnerability could expose it. The server also sets HttpOnly, SameSite=Lax cookies (Secure in production), Helmet headers, explicit CORS and cross-site mutation checks. Offline logout clears browser token storage, but server-side revocation/cookie clearing requires a reachable backend; verify logout again once connected.

---

## Installation

### Prerequisites

- **Node.js `22.24.0`** (pinned in `.nvmrc`; package engines allow `^22.12.0 || ^24.0.0 || ^26.0.0`)
- **npm 11.21+ or 12+** with support for the project’s install-script policy. Validation used Node 26.15.0 and npm 11.21.3; the other declared Node versions were not exercised in this review. SQLite 13 requires Node 22 or later.

Verify your environment:

```bash
node -v
npm -v
```

### Install Dependencies

From the repository root, install dependencies for the root, `apps/web`, and `apps/api` workspaces in one command:

```bash
git clone https://github.com/Adhithiya-77/College-portal-system.git CampusConnect
cd CampusConnect
npm install
```

**Next** → [Create your environment files](#environment-setup)

---

## Environment Setup

Choose your shell to create local files from the [backend template](apps/api/.env.example) and [frontend template](apps/web/.env.example). Skip any file you have already configured.

<details>
<summary><strong>Windows PowerShell</strong></summary>

```powershell
if (!(Test-Path apps/api/.env)) { Copy-Item apps/api/.env.example apps/api/.env }
if (!(Test-Path apps/web/.env)) { Copy-Item apps/web/.env.example apps/web/.env }
```

</details>

<details>
<summary><strong>macOS or Linux</strong></summary>

```bash
cp -n apps/api/.env.example apps/api/.env
cp -n apps/web/.env.example apps/web/.env
```

</details>

- **Backend (`apps/api/.env`):**
  - Required: `JWT_SECRET` (use a random secret of 32+ characters in production), `ADMIN_ID`, and `ADMIN_PASSWORD`.
  - Optional/defaults: `PORT=5000`, `NODE_ENV=development`, `CORS_ORIGIN=http://localhost:5173`, `DB_PATH=./data/campusconnect.db`, `JWT_EXPIRES_IN=8h`, `COOKIE_SECURE=false`, `BCRYPT_ROUNDS=10`.
  - Set your own values for the blank secret and password fields in the template before starting. Generate a secret with `node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"`.
  - `TRUST_PROXY` defaults to no trusted proxy; configure it to match the actual HTTPS proxy topology. `SERVE_FRONTEND` defaults to true in production and false in development.
  - Admin credentials are never exposed in frontend code or API responses. The API reads `apps/api/.env` and resolves relative database paths from `apps/api`. Process environment variables take precedence.
- **Frontend (`apps/web/.env`):**
  - API requests default to the same-origin `/api` path and use the Vite development proxy.
  - Optionally set `VITE_BACKEND_URL=http://127.0.0.1:5000` to override the development proxy target. For Vercel, set `API_ORIGIN` in project settings and leave `VITE_API_URL` unset. Vite variables are public build-time settings.

**Next** → [Start both services](#running-the-application)

---

## Running the Application

Start both the **frontend** and **backend** together from the repository root with a single command:

```bash
npm run dev
```

The root launcher checks ports 5000–5099 and 5173–5199, selects the first available port in each range, and passes the selected backend URL directly to Vite. It never terminates an existing listener. It stops both child processes if either exits with an error.

Once the terminal shows both servers are ready, try these local links on the computer running CampusConnect.

| Open the default URL | What to expect |
| --- | --- |
| [Portal](http://127.0.0.1:5173/) | Sign-in page or your existing session |
| [Backend health](http://127.0.0.1:5000/api/health) | JSON with `"status": "ok"` |
| [Health through Vite](http://127.0.0.1:5173/api/health) | The same response through the frontend proxy |

<details>
<summary><strong>A link fails or opens another project</strong></summary>

Use the URLs printed by the launcher if either default port is occupied. Append `/api/health` to each server URL to check it. The default backend API base is `http://127.0.0.1:5000/api`.

Set `PORT` to choose the preferred backend port. Vite receives the selected backend URL automatically. When running Vite separately, set `VITE_BACKEND_URL` to that backend URL.

</details>

<details>
<summary><strong>Run one service, build or preview</strong></summary>

```bash
npm run frontend   # Start only the Vite frontend dev server
npm run backend    # Start only the Express backend in watch mode
npm run build      # Build the frontend production bundle
npm start          # Production Express server + built frontend (configure production env first)
```

</details>

[First sign-in](#choose-your-role) · [Run tests](#testing) · [All root scripts](package.json)

[↑ Contents](#table-of-contents)

---

## Database

CampusConnect uses **SQLite** via `better-sqlite3` (default file: `apps/api/data/campusconnect.db`) with `PRAGMA journal_mode = WAL` and `PRAGMA foreign_keys = ON`.

On backend startup, `apps/api/src/db/init.js` automatically:
1. Applies the schema and any missing column migrations non-destructively.
2. Removes expired entries from `revoked_tokens`.
3. Seeds the initial Administrator account from `ADMIN_ID` / `ADMIN_PASSWORD` if no admin exists.
4. Does not seed sample records; a new database contains only the environment-configured Admin account.

Manual backend database commands:

```bash
npm run init-db --workspace=campusconnect-backend   # Initialize/migrate schema and ensure admin exists
```

Student accounts created through the portal remain pending until the student enters their one-use activation token and chooses a password. Sample data seeding is disabled outside the automated test environment.

<details>
<summary><strong>Database Design — Tables and Relationships</strong></summary>

- `departments` (`id` PK, `code` UNIQUE, `name`, `description`, `hod_id` UNIQUE, `status`, `created_at`, `updated_at`)
- `users` (`id` PK, `login_id` UNIQUE, `password_hash`, `role`, `name`, `email`, `phone`, `department_id` FK -> `departments.id`, `designation`, `active`, `account_status`, `account_activated_at`, `must_change_password`, `password_changed_at`, `created_at`, `updated_at`)
- `classes` stores department, year of study, section, advisor, co-advisor and archive status. Attendance retains the original class reference.
- `students` (`user_id` PK/FK -> `users.id` ON DELETE CASCADE, `register_no` UNIQUE, `year`, `section`, `class_id` FK -> `classes.id`)
- `academic_years` stores both mandatory term date ranges. A partial unique index permits only one row with a non-null `active_term` (1 or 2).
- `subjects` holds the department catalogue. `subject_offerings` references a subject and year, stores term and study year, and generates the semester. A unique key prevents duplicate offerings. Closed terms retain a snapshot of catalogue details.
- `faculty_assignments` links offerings to teachers with assignment and end timestamps. A partial unique index allows one open assignment per offering.
- `student_academic_records` links students, departments, academic years and classes. Each record retains the section, class name, term, year of study, generated semester and status. Only one current or final record is allowed per student.
- `academic_progressions` links the previous record to the new record, acting admin and timestamp. Graduation closes the final record without a successor. Each source record can progress only once.
- `student_attendance`, `teacher_attendance` and `hod_attendance` remain independent of subject offerings. Progression leaves existing attendance rows unchanged.
- `leave_requests` stores the applicant and reviewer as foreign keys to `users`, the applicant role, department and class references and names at filing, type, inclusive dates, reason, status, remarks and timestamps. Indexes cover applicant dates, class, department and role. Startup adds the table and indexes without changing the attendance tables. Classes with leave history are archived. Deactivate linked users to retain their history.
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

[↑ Contents](#table-of-contents)

---

## API Documentation

The default base URL is `http://localhost:5000/api`. Protected routes accept `Authorization: Bearer <jwt>` or the `httpOnly` `cc_token` cookie.

Expand a topic to see its endpoints and open the Express route files.

<a name="auth-api"></a>
<details>
<summary><strong>Sign-in and account activation</strong></summary>

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `POST` | `/auth/login` | Public (rate-limited) | Login with `{ loginId, password, remember? }` across all 4 roles |
| `POST` | `/auth/activate-account` | Public (rate-limited) | Activate pending student account `{ token, password, confirmPassword }` |
| `POST` | `/auth/reset-password` | Public (rate-limited) | Reset password via single-use token `{ token, password, confirmPassword }` |
| `POST` | `/auth/forgot-password` | Public (rate-limited) | Submit password reset request notification to administrators |
| `POST` | `/auth/logout` | Authenticated / Optional | Revoke JWT `jti` and clear `cc_token` cookie |
| `GET` | `/auth/me` | Authenticated | Return current authenticated user profile |
| `POST` | `/auth/change-password` | Authenticated | Verify current password, update password, and renew JWT |

[authRoutes.js](apps/api/src/routes/authRoutes.js)

</details>

<a name="admin-api"></a>
<details>
<summary><strong>Health, dashboards and administration</strong></summary>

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

[dashboardRoutes.js](apps/api/src/routes/dashboardRoutes.js) · [adminRoutes.js](apps/api/src/routes/adminRoutes.js)

</details>

<a name="academic-api"></a>
<details>
<summary><strong>Academic years, subjects and progression</strong></summary>

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `GET` | `/academics/overview` | Admin | Calendar, semester counts, allocations and progression history |
| `POST` / `PUT` | `/academics/years` / `/academics/years/:id` | Admin | Configure a year and both term ranges |
| `POST` | `/academics/years/:id/activate` | Admin | Activate term 1 or 2 with explicit confirmation |
| `POST` | `/academics/progression/preview` | Admin | Inspect a source year, term and target year, including class checks |
| `POST` | `/academics/progression/confirm` | Admin | Submit the preview version, exclusions, confirmation and graduation consent |
| `GET` | `/academics/subjects?departmentId=…` | HOD (own), Admin | Catalogue, offerings, eligible faculty, workload and assignment history |
| `POST` / `PUT` | `/academics/subjects` / `/academics/subjects/:id` | HOD | Create or edit a department subject |
| `POST` | `/academics/subjects/:id/archive` | HOD | Retire a catalogue entry |
| `POST` | `/academics/offerings` | HOD | Offer a subject with optional faculty |
| `PUT` | `/academics/offerings/:id/faculty` | HOD | Assign, replace or remove faculty with the previous assignment ID for changes |
| `GET` | `/academics/my-subjects` | Teacher | Own assigned subjects with sections and student rosters |
| `GET` | `/academics/me` | Student | Own current allocation, subjects, faculty and academic history |

[academicRoutes.js](apps/api/src/routes/academicRoutes.js)

</details>

<a name="attendance-api"></a>
<details>
<summary><strong>Classes, daily attendance and reports</strong></summary>

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/classes` | List classes visible to the signed-in account |
| `GET` | `/classes/:id/students` | Read an authorized class roster |
| `POST` / `PUT` / `DELETE` | `/classes` / `/classes/:id` | Manage classes and advisor assignments |
| `GET` / `POST` | `/attendance/students` | View permitted records or mark students as an assigned Advisor or Co-Advisor |
| `GET` / `POST` | `/attendance/teachers` | View permitted records or mark teachers as department HOD |
| `GET` / `POST` | `/attendance/hods` | View permitted records or mark HODs as Admin |
| `GET` | `/attendance/reports/summary` | Filter recorded days by `type` (students, teachers or hods), `from` and `to` |

[classRoutes.js](apps/api/src/routes/classRoutes.js) · [attendanceRoutes.js](apps/api/src/routes/attendanceRoutes.js) · [Leave indicators](#leave-management)

</details>

<a name="leave-management-api"></a>
<details>
<summary><strong>Leave applications, decisions and summaries</strong></summary>

All routes use the authenticated account. List endpoints accept an optional `status` of `pending`, `approved`, `rejected` or `withdrawn`. The portal applies its other filters to the authorized results.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `POST` | `/leave` | Submit `leaveType`, `startDate`, `endDate` and `reason`. Dates use `YYYY-MM-DD` |
| `GET` | `/leave/mine` | Personal history for Student, Teacher or HOD |
| `GET` | `/leave/requests?status=pending` | Authorized review queue. Omit the filter to include previous decisions |
| `GET` | `/leave/overview` | Department student records for an assigned HOD or college records for Admin |
| `GET` | `/leave/summary?scope=mine` | Total and counts by status for an authorized scope of `mine`, `requests` or `overview` |
| `PATCH` | `/leave/:id/approve` | Approve with optional `remarks` |
| `PATCH` | `/leave/:id/reject` | Reject with required `remarks` |
| `PATCH` | `/leave/:id/withdraw` | Withdraw the applicant's own pending request |
| `GET` | `/leave/attendance?date=YYYY-MM-DD` | Approved indicators for the marker's roster. Teachers must also send `classId` |

Attendance history includes `indicator`. The existing `/attendance/reports/summary` response includes `approvedLeaveDays` and `onDutyDays` per person and in totals. The portal sends `automatic: true` on default attendance choices so the server can reject stale defaults.

[leaveRoutes.js](apps/api/src/routes/leaveRoutes.js)

</details>

<a name="people-api"></a>
<details>
<summary><strong>Accounts and departments</strong></summary>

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

[studentRoutes.js](apps/api/src/routes/studentRoutes.js) · [teacherRoutes.js](apps/api/src/routes/teacherRoutes.js) · [hodRoutes.js](apps/api/src/routes/hodRoutes.js) · [userRoutes.js](apps/api/src/routes/userRoutes.js) · [departmentRoutes.js](apps/api/src/routes/departmentRoutes.js)

</details>

<a name="campus-api"></a>
<details>
<summary><strong>Announcements, clubs, events and notifications</strong></summary>

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `GET` / `POST` / `PUT` / `DELETE` | `/announcements` / `/my-feed` / `/:id` | Authenticated / Admin, HOD, Teacher | Targeted announcements with priority and expiry date |
| `GET` / `POST` / `PUT` / `DELETE` | `/clubs` / `/clubs/:id` | Authenticated / Admin, HOD | Club management (`/:id/join`, `/:id/leave`, `/:id/members`) |
| `GET` / `POST` / `PUT` / `DELETE` | `/events` / `/events/:id` | Authenticated / Admin, HOD | Event management (`/:id/cancel`, `/my-registrations`, `/:id/registrations`, `/:id/register`) |
| `GET` / `PUT` / `POST` / `DELETE` | `/notifications` | Authenticated | List, `/unread-count`, `/read`, `/:id/read`, `/read-all`, `/:id` |

[announcementRoutes.js](apps/api/src/routes/announcementRoutes.js) · [clubRoutes.js](apps/api/src/routes/clubRoutes.js) · [eventRoutes.js](apps/api/src/routes/eventRoutes.js) · [notificationRoutes.js](apps/api/src/routes/notificationRoutes.js)

</details>

[↑ Contents](#table-of-contents)

---

## Testing

**Workspace verification:** All 60 tests passed across four suites, along with the Vite production build and the startup checks. The tests used isolated SQLite databases. The web-only install and build also succeeded without the API workspace.

```bash
npm test                # Existing workflows and security/migration regressions
npm run build           # Production frontend build
npm run test:startup    # HTTP/process checks; run the build first
npm ls --depth=0        # Workspace dependency consistency
npm audit              # Registry advisory check
git diff --check
git diff --cached --check
```

| Suite | Verified coverage |
| --- | --- |
| [API and security](apps/api/tests/api.test.js) | 18 tests: all roles, manual IDs, initial passwords, activation expiry/single use, logout, department isolation, class and attendance permissions, events, notifications and persistence |
| [Academic management](apps/api/tests/academics.test.js) | 14 tests: calendar validation, semesters, faculty eligibility/history, rosters, progression/exclusions/graduation, stale previews, rollback and historical preservation |
| [Leave management](apps/api/tests/leave.test.js) | 17 tests: all review hierarchies, isolation/transfers, overlaps, withdrawals, notification rollback, attendance/OD integration and unchanged percentages |
| [Hardening regressions](apps/api/tests/hardening.test.js) | 11 tests: all-session revocation, reactivation, mandatory password gates, transferred advisors, bcrypt byte limits, invalid requests, JWT algorithms/expiry, legacy migration, retained attendance and verified backup/restoration |

The [startup checker](scripts/verify-startup.js) verified root production startup, SPA routes, static assets, security headers, configured cookie expiry, authentication throttling, login, API health and a restart using the same temporary database. It also verified root development startup, direct/proxied health, login and bootstrap. The shutdown handler exited cleanly after an internally emitted SIGTERM; real Linux service-manager signals were not tested on this Windows host.

Vercel’s route parser matched all 54 account and portal paths and the five tested API paths using an example origin. These checks run locally and require no deployment.

`npm install`, `npm ci` and `npm ls --depth=0` passed. The earlier review included a registry advisory scan. The SQLite source snapshot passed integrity/foreign-key checks, and hashing confirmed source files remained unchanged. See the [historical implementation report](docs/IMPLEMENTATION_REPORT.md) for findings and limitations. No lint script or frontend interaction-test suite is configured.

[↑ Contents](#table-of-contents)

---

## Remaining Development

### Implemented
- Full backend REST API with Express, SQLite (`better-sqlite3`), Zod validation, `bcrypt`, JWT + cookie auth, token revocation, and audit logging.
- Role-protected React frontend across Student, Teacher, HOD, and Admin portals connected to the live backend.
- Automated backend API and security test suite (`npm test`) and Vite production build (`npm run build`).

### Features Requiring Further Verification
- **Interactive End-to-End Browser Testing:** Full live browser click-through across all four dashboards, browser back-navigation after logout, and responsive layouts should be verified in a live browser session.
- **Token Delivery Channel:** Account activation and password reset tokens are currently displayed once in the management modal for manual sharing; email/SMS delivery is not integrated.
- **Deployment acceptance:** Perform manual role/responsive checks and a restore drill on the selected host. HTTPS proxy and Linux service installation need verification in that environment.

<details>
<summary><strong>Planned Enhancements</strong></summary>

The following modules are future enhancements and are not implemented:

- Examination and result management.
- Timetable management.
- Assignment management.
- Academic analytics.
- Placement management.

</details>

---

## Deployment

### Vercel with a persistent API host

Vercel serves the Vite frontend. Express and SQLite run on one Node host with a persistent local disk. The browser keeps its same-origin `/api` requests, including session cookies and bearer headers. The [Vercel configuration](apps/web/vercel.mjs) forwards the full path to the API host and serves the React entry point for account and role routes.

| Vercel project setting | Value |
| --- | --- |
| Project | `campusconnect-adhithiya` |
| Root Directory | `apps/web` |
| Include source files outside Root Directory | Enabled for the root npm workspace and lockfile |
| Framework preset | Vite |
| Node.js | 22.x |
| Install Command | `npm ci --workspace=campusconnect-frontend --include=dev` |
| Build Command | `npm run build` |
| Output Directory | `dist` |
| Environment variable | `API_ORIGIN` set to the API host's HTTPS origin, e.g. `https://api.example.org` |

1. Prepare a Node host with persistent local storage and HTTPS. Install from the repository root with `npm ci --workspace=campusconnect-backend --omit=dev`. Use the [API template](apps/api/.env.example) and the production settings below. Keep the host's credentials in its private environment.
2. For an existing portal, use the [backup procedure](#backup-and-recovery) to transfer a verified SQLite snapshot securely. Set `DB_PATH` to the restored file before starting the server. Preserve the existing JWT secret and administrator settings for continuity.
3. Set `SERVE_FRONTEND=false` and `CORS_ORIGIN=https://campusconnect-adhithiya.vercel.app` or the actual HTTPS portal origin. Start with `npm start` from the repository root. Check the API host's `/api/health` before connecting it to Vercel.
4. In Vercel, verify the settings above and set `API_ORIGIN` for the intended environment. Use only the origin, with no `/api` suffix. Leave `VITE_API_URL` unset. The configuration rejects missing or invalid origins. Keep database files, passwords and JWT secrets on the API host.
5. When ready to release, use the repository root with the linked project or connect a reviewed Git branch. The existing project was created from compiled files. Check the [monorepo settings](https://vercel.com/docs/monorepos) before linking. After a future release, verify `/api/health`, `/api/auth/me` (401 when signed out), sign-in, logout, account recovery and a direct dashboard URL on the portal domain.

The [CLI exclusions](.vercelignore) omit the API workspace, local data, backups and environment files. Git ignores private files separately. Only the web build output is public. The current static deployment needs a new release after the host and `API_ORIGIN` are ready.

### Single-host alternative

For one Express process serving both the web build and API, set `SERVE_FRONTEND=true` and use a persistent Node host behind an HTTPS reverse proxy.

```bash
npm ci
npm test
npm run build
npm run test:startup
npm start
```

`npm start` selects production mode. The startup checks use temporary databases. Supply the production environment for the final start.

| Production variable | Required setting |
| --- | --- |
| `NODE_ENV` | `production` (root start sets this automatically) |
| `PORT` | Internal HTTP port, default `5000` |
| `DB_PATH` | Absolute persistent local-disk path, e.g. `/var/lib/campusconnect/campusconnect.db` |
| `JWT_SECRET` | Unique random secret, at least 32 characters; placeholders are rejected |
| `JWT_EXPIRES_IN` | Positive lifetime, e.g. `8h` |
| `COOKIE_SECURE` | `true`; access the application through HTTPS |
| `CORS_ORIGIN` | Explicit comma-separated HTTPS origins, e.g. `https://portal.your-college.edu`; no wildcard or trailing slash |
| `ADMIN_ID`, `ADMIN_PASSWORD` | Bootstrap identifier and unique password (12+ characters, at most 72 UTF-8 bytes); existing credentials are never reset |
| `BCRYPT_ROUNDS` | Integer 10–15; benchmark the host before raising the cost |
| `TRUST_PROXY` | Empty for direct connections; `1` only if every request passes through exactly one trusted proxy |
| `SERVE_FRONTEND` | `false` for the Vercel API host. Use `true` for a single host with a built frontend. |

Keep the database directory writable by the service account, including SQLite WAL/SHM files. Keep environment files private and outside the served frontend. Restrict the internal port to the trusted proxy and ensure it overwrites forwarded headers. Same-origin hosting preserves the existing SameSite cookie behavior.

The [systemd service example](docs/campusconnect.service.example) uses a dedicated user, persistent storage and `Restart=on-failure`. Adapt executable paths and create the service user/storage/environment file on the host before installation. The server handles SIGINT/SIGTERM, drains HTTP connections and closes SQLite, with a ten-second shutdown limit. Use the hosting platform’s equivalent restart policy if systemd is unavailable. Monitor `GET /api/health` (200 when SQLite responds, 503 otherwise) and disk capacity.

SQLite 13 ships native prebuilds. The existing npm install-script policy explicitly denies its unnecessary rebuild hook, avoiding an npm native-build detection issue; esbuild and bcrypt retain their approved hooks. Use the supported npm version and the root lockfile. Avoid `--dangerously-allow-all-scripts`, which bypasses that policy.

### Backup and recovery

```bash
npm run backup --workspace=campusconnect-backend -- /secure/backups/campusconnect-YYYYMMDD-HHMM.db
```

The command requires an existing source database, uses SQLite’s online backup API to include committed WAL data, refuses overwrite and verifies integrity/foreign keys. Use a unique destination each time, restrict access (Windows also needs an appropriate ACL), encrypt off-host copies, and schedule backups/retention with the host. Back up before releases/migrations. Copying only a live `.db` file can miss WAL transactions; the [SQLite backup documentation](https://www.sqlite.org/backup.html) describes consistent snapshots.

To restore:

1. Stop the application and all other writers. Preserve the current database and its WAL/SHM files together in a separate recovery directory.
2. Copy a verified standalone backup into a **new empty persistent directory**. Do not place it alongside old WAL/SHM files or overwrite the only recovery copy.
3. Set `DB_PATH` to that new file, grant the service account directory access, and start the application. Startup applies additive migrations and retains existing administrator credentials.
4. Check health, login, academic history, attendance and leave records. Keep the prior directory until acceptance, and rehearse this process on a test host.

Do not run legacy reset/seed utilities against production. Test fixtures remain restricted to automated temporary databases. Seven previously tracked backup files were removed from the current Git index while their local copies were preserved. **Earlier Git commits still contain those backups:** review repository exposure, rotate potentially exposed credentials/secrets and arrange coordinated history cleanup before sharing publicly. No history rewrite or push was performed.

[↑ Back to top](#campusconnect) · [Contents](#table-of-contents)
