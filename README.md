<div align="center">

<img src="assets/banner.svg" alt="CampusConnect banner" width="100%"/>

<img src="assets/typing.svg" alt="CampusConnect taglines" width="700"/>

<br/>

![React](https://img.shields.io/badge/Frontend-React%20%2B%20Vite-61DAFB?style=for-the-badge)
![Node](https://img.shields.io/badge/Backend-Node.js%20%2B%20Express-339933?style=for-the-badge)
![SQLite](https://img.shields.io/badge/Database-SQLite-003B57?style=for-the-badge)
![JWT](https://img.shields.io/badge/Auth-JWT%20%2B%20bcrypt-F59E0B?style=for-the-badge)
![Status](https://img.shields.io/badge/Status-Active%20Development-22C55E?style=for-the-badge)

**[📖 About](#-about) · [👥 Roles](#-roles--permissions) · [✨ Features](#-features) · [🧰 Tech Stack](#-tech-stack) · [🚀 Setup](#-getting-started) · [🧪 Tests](#-testing) · [🔮 Roadmap](#-roadmap)**

</div>

<img src="assets/divider.svg" width="100%" alt=""/>

## 📖 About

**CampusConnect** is a full-stack college management and communication portal that connects **students, teachers, HODs and administrators** on one secure platform.

It replaces scattered notice boards, group chats and manual paperwork with role-based dashboards for announcements, clubs, events, notifications and user management, with permissions enforced on the backend, down to the department level.

> 🎯 **Goal:** reduce administrative effort, improve communication and make college information easy to reach for everyone.

<img src="assets/divider.svg" width="100%" alt=""/>

## 🎬 How It Works

```mermaid
flowchart LR
    A[🔑 Login] --> B{Role detected}
    B -->|🎒| S[Student Dashboard]
    B -->|👩‍🏫| T[Teacher Dashboard]
    B -->|🧑‍💼| H[HOD Dashboard]
    B -->|🛡️| D[Admin Dashboard]
    S & T & H & D --> E[📢 Announcements]
    S & T & H & D --> F[🎭 Clubs]
    S & T & H & D --> G[🎉 Events]
    S & T & H & D --> N[🔔 Notifications]
```

<img src="assets/divider.svg" width="100%" alt=""/>

## 👥 Roles & Permissions

| Feature | 🎒 Student | 👩‍🏫 Teacher | 🧑‍💼 HOD | 🛡️ Admin |
|---|:---:|:---:|:---:|:---:|
| View own profile | ✅ | ✅ | ✅ | ✅ |
| Manage students | ❌ | 🏢 Own dept | 🏢 Own dept | 🌐 All |
| Manage teachers | ❌ | ❌ | 🏢 Own dept | 🌐 All |
| Manage HODs | ❌ | ❌ | ❌ | 🌐 All |
| Manage departments | ❌ | ❌ | ❌ | 🌐 All |
| View announcements | 👀 Relevant | 👀 Relevant | 🏢 Department | 🌐 All |
| Manage announcements | ❌ | ☑️ Authorized | 🏢 Department | 🌐 All |
| Join clubs | ✅ | ☑️ Authorized | 🏢 Department | 🌐 All |
| Register for events | ✅ | ☑️ Authorized | 🏢 Department | 🌐 All |
| View notifications | 👤 Own | 👤 Own | 👤 Own | 👤 Own |

> 🔒 Every sensitive permission is verified by the backend, not just hidden in the UI.

<img src="assets/divider.svg" width="100%" alt=""/>

## ✨ Features

<details open>
<summary><b>🔐 Authentication & Security</b></summary>
<br/>

- 🚪 One login page for all four roles, with automatic role detection
- 🔑 JWT sessions with session validation and protected routes
- 🧂 bcrypt password hashing and password complexity rules
- 🚫 Logout token revocation and HTTP-only cookie support
- 🆕 Forced password change for first-time Teacher and HOD accounts
- 📝 Audit logging of administrative activity
- 🛡️ Zod validation, Helmet headers, CORS limits, rate limiting, parameterized SQL, centralized error handling

</details>

<details open>
<summary><b>🎒 Student Management</b></summary>
<br/>

- ➕ Create, update, deactivate and manage student accounts
- 🔎 Search and filter student records
- 🏢 Department-based access restrictions
- 📧 Account activation through single-use, expiring tokens
- 🔐 Students set their own initial password
- 👤 Personal profile and password management

</details>

<details open>
<summary><b>👩‍🏫 Teacher & 🧑‍💼 HOD Management</b></summary>
<br/>

- ➕ HODs and Admins create teacher accounts; Admins create HOD accounts
- 🏷️ Employee and department information, with HODs assigned to departments
- 🔑 Temporary initial passwords with mandatory first-login change
- 👥 HODs manage their department's students, teachers, announcements, clubs and events
- 📊 Department-level dashboards

</details>

<details open>
<summary><b>🛡️ Admin & Department Management</b></summary>
<br/>

- 🌐 College-wide user management for students, teachers and HODs
- 🏛️ Create and manage departments
- 🔄 Activate and deactivate accounts
- 📈 System-wide dashboard statistics
- 🧾 Activity and audit log access

</details>

<details open>
<summary><b>📢 Announcements</b></summary>
<br/>

- ✍️ Create, update and delete announcements
- 🌐 College-wide or 🏢 department-specific
- 🎯 Year and section targeting
- 👀 Role-based visibility
- ⏰ Priority levels and expiry dates

</details>

<details open>
<summary><b>🎭 Clubs</b></summary>
<br/>

- 🏗️ Create and manage college-wide or department clubs
- 🙋 Join and leave clubs
- 🚫 Duplicate membership prevention
- 👥 Club details and member lists

</details>

<details open>
<summary><b>🎉 Events</b></summary>
<br/>

- 📅 Create and manage events, organized by department
- 📝 Event registration with deadline enforcement
- 👥 Participant capacity limits
- ❎ Registration cancellation
- ⏳ Upcoming and completed event views

</details>

<details open>
<summary><b>🔔 Notifications</b></summary>
<br/>

- 📬 User-specific alerts for announcements, events, registrations and club updates
- 🔴 Unread notification count
- ✅ Mark one or all notifications as read
- 🗑️ Delete notifications

</details>

<img src="assets/divider.svg" width="100%" alt=""/>

## 🧰 Tech Stack

| Layer | Technologies |
|---|---|
| 🎨 **Frontend** | React.js, Vite, JavaScript, CSS3, React Router DOM, Axios |
| ⚙️ **Backend** | Node.js, Express.js |
| 🗄️ **Database** | SQLite, better-sqlite3 |
| 🔒 **Security** | JWT, bcrypt, Zod, Helmet, express-rate-limit, dotenv |
| 🛠️ **Tooling** | VS Code, Git, GitHub, npm, automated API tests |

<img src="assets/divider.svg" width="100%" alt=""/>

## 🗂️ Project Structure

```text
CampusConnect/
├── 🎨 frontend/
│   ├── src/
│   │   ├── components/    # reusable UI
│   │   ├── context/       # auth & app state
│   │   ├── layouts/       # dashboard layouts
│   │   ├── pages/         # auth, student, teacher, hod, admin
│   │   ├── services/      # Axios API calls
│   │   └── styles/
│   └── vite.config.js
├── ⚙️ backend/
│   ├── src/
│   │   ├── config/  db/  middleware/
│   │   └── routes/  services/  utils/
│   ├── data/  uploads/  tests/
│   └── .env.example
└── 📄 README.md
```

<details>
<summary><b>🗄️ Database tables</b></summary>
<br/>

`users` · `departments` · `students` · `teachers` · `announcements` · `clubs` · `club_members` · `events` · `event_registrations` · `notifications` · `notification_reads` · `notification_deletions` · `audit_logs` · `revoked_tokens` · `account_tokens`

Primary keys, foreign keys, unique constraints and indexes keep data consistent, and migrations preserve existing records.

</details>

<details>
<summary><b>🔌 API modules (REST under <code>/api</code>)</b></summary>
<br/>

| Module | Operations |
|---|---|
| Authentication | Login, logout, session check, password change |
| Students / Teachers | Create, view, update, deactivate, search |
| HODs / Departments | Create, view, update, deactivate |
| Admin | Dashboard, user management, activity logs |
| Announcements | CRUD, audience filtering |
| Clubs | CRUD, membership |
| Events | CRUD, registration |
| Notifications | View, unread count, read, delete |
| Dashboard | Statistics and bootstrap data |

</details>

<details>
<summary><b>👤 Account creation workflow</b></summary>
<br/>

| Role | Created by | Initial password | Changes password |
|---|---|---|---|
| Student | Authorized staff | Set by student via activation link | Student |
| Teacher | HOD / Admin | Temporary, set by HOD / Admin | Teacher |
| HOD | Admin | Temporary, set by Admin | HOD |
| Admin | Environment setup | Secure configuration | Admin |

</details>

<img src="assets/divider.svg" width="100%" alt=""/>

## Getting Started

**Prerequisites:** Node.js 22.24.0 (the version in `.nvmrc`) and npm. The backend uses SQLite native code, so use this Node version when installing or starting it. With nvm-windows, run `nvm install 22.24.0` and `nvm use 22.24.0`, then confirm with `node --version`.

### Start the backend

Open PowerShell in the `College-portal-system` project folder and run:

```powershell
cd .\backend
npm.cmd install
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
npm.cmd run init-db
npm.cmd run dev
```

Keep this terminal open. The API runs at `http://localhost:5000`. The server initializes the database when it starts, so `init-db` is optional after the first setup. Keep your existing `.env` file because it contains the local administrator credentials and database settings.

### Start the frontend

Open a second PowerShell terminal in the `College-portal-system` project folder and run:

```powershell
cd .\frontend
npm.cmd install
npm.cmd run dev
```

Open the URL printed by Vite, usually `http://localhost:5173`. If that port is busy, Vite may use `5174` or another nearby port. The development backend allows those local Vite ports. The frontend `.env` uses the API at `http://localhost:5000/api` with mock mode disabled.

If the sign-in page says it cannot verify the session, check that the backend terminal is still running and that `http://localhost:5000/api/health` returns `{"status":"ok","service":"campusconnect-backend"}`.
## 🧪 Testing

```powershell
cd .\backend
npm.cmd test
cd ..\frontend
npm.cmd run build
```

<img src="assets/divider.svg" width="100%" alt=""/>

## 📊 Project Status

| Area | Status |
|---|:---:|
| Frontend dashboards and design | ✅ Completed |
| Backend, SQLite database, auth, role-based access | ✅ Implemented |
| Student, teacher, HOD, admin, department management | ✅ Implemented |
| Announcements, clubs, events, notifications | ✅ Implemented |
| Account activation and password management | ✅ Implemented |
| Automated backend testing | ✅ Implemented |
| Interactive browser verification | ⏳ Pending |
| Email / SMS integration | ⏳ Pending |
| Production deployment | ⏳ Pending |

<img src="assets/divider.svg" width="100%" alt=""/>

## 🔮 Roadmap

- [ ] 📧 Email and SMS for account activation
- [ ] ⚡ Real-time notifications
- [ ] 📎 Document and profile image uploads
- [ ] 📈 Academic performance analytics
- [ ] 🗓️ Attendance and timetable management
- [ ] 📚 Assignment and study material sharing
- [ ] 📤 Reports and data exports
- [ ] ☁️ Cloud deployment, monitoring and backups

<img src="assets/divider.svg" width="100%" alt=""/>

<div align="center">

📄 Academic and portfolio project · open-source license to be added

### 🎓 CampusConnect: Connecting Students, Faculty and Administration

⭐ If you like this project, give it a star!

</div>
