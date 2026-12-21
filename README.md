# CampusConnect

<img src="assets/banner.svg" alt="CampusConnect" width="100%" />

CampusConnect is a college management and communication portal for students, teachers, Heads of Department (HODs), and administrators. It brings role-aware dashboards, account management, announcements, clubs, events, and notifications into one web application.

## Project overview

The application uses a React frontend and an Express API backed by SQLite. All four roles use a common login flow. API authorization enforces role and department scope.

## Technology stack

| Area | Technologies |
| --- | --- |
| Frontend | React, Vite, JavaScript, React Router, Axios, Chart.js |
| Backend | Node.js, Express |
| Database | SQLite through better-sqlite3 |
| Authentication and security | JWT, bcrypt, cookie-parser, Zod, Helmet, express-rate-limit |
| Development | npm workspaces, concurrently, Node watch mode, Node test runner |

## Project structure

```text
CampusConnect/
├── assets/                     # README SVG artwork
├── backend/
│   ├── src/
│   │   ├── config/             # Validated server environment configuration
│   │   ├── db/                 # SQLite connection, schema, initialization, seed data
│   │   ├── middleware/         # Authentication, validation, rate limits, errors
│   │   ├── routes/             # REST API route modules
│   │   ├── services/           # Shared backend services
│   │   └── utils/              # Access, audit, date, error, and serialization helpers
│   ├── data/                   # Runtime SQLite database directory
│   ├── tests/                  # Backend API tests
│   ├── uploads/                # Runtime upload directory
│   ├── .env.example            # Backend environment template
│   └── package.json            # Backend scripts and dependencies
├── frontend/
│   ├── public/images/          # Static image assets
│   ├── src/                    # React app, pages, components, contexts, services, styles
│   ├── .env.example            # Frontend environment template
│   ├── package.json            # Frontend scripts and dependencies
│   └── vite.config.js          # Vite server and API proxy configuration
├── .env.example                # Combined environment reference
├── .gitignore
├── .nvmrc                      # Node 22.24.0
├── package.json                # Private npm workspace and root commands
├── package-lock.json           # Locked workspace dependency graph
└── README.md
```

The root `package.json` coordinates both workspaces. Install dependencies from the root and retain the root `package-lock.json` for reproducible installs. The root `.env.example` documents backend and frontend settings; each workspace also has its own template. `backend/data/` and `backend/uploads/` hold runtime data and should be persisted appropriately outside ephemeral hosts.

## Prerequisites

Use Node.js `22.24.0` as pinned in `.nvmrc`. The package engine ranges allow Node `^20.19.0`, `^22.12.0`, or `^26.0.0`. npm is required for workspace installation and scripts.

Check the installed versions with:

```bash
node -v
npm -v
```

## Installation

```bash
git clone <repository-url>
cd CampusConnect
npm install
```

Replace `<repository-url>` with the repository location. Dependencies for the frontend, backend, and root tools are managed through npm workspaces from this directory.

## Environment configuration

Create local environment files from the templates. From the repository root, for example:

```bash
# macOS or Linux
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env

# Windows PowerShell
Copy-Item backend/.env.example backend/.env
Copy-Item frontend/.env.example frontend/.env
```

The backend loads `backend/.env` and requires `JWT_SECRET`, `ADMIN_ID`, and `ADMIN_PASSWORD`. Configure a unique random JWT secret of at least 32 characters for production. The initial administrator credentials are sourced from `ADMIN_ID` and `ADMIN_PASSWORD`; the account is created on first database initialization. Set a secure password and never commit local environment files.

Other backend settings in the example include `PORT` (default 5000), `NODE_ENV`, `CORS_ORIGIN`, `DB_PATH`, `SEED_DEMO_DATA`, `JWT_EXPIRES_IN`, `COOKIE_SECURE`, `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PHONE`, `ADMIN_DESIGNATION`, `DEFAULT_USER_PASSWORD`, and `BCRYPT_ROUNDS`. The example values are templates and should be reviewed before use.

The frontend template provides `VITE_USE_MOCK` and `VITE_API_URL`. In development the API URL defaults to `http://localhost:5000/api`; Vite proxies `/api` to the backend host derived from this setting. Frontend variables are bundled into client code, so do not put secrets in them. SQLite needs no external database service. `DB_PATH` is resolved relative to the backend directory's parent, which makes the default file `backend/data/campusconnect.db`.

## Run the application

From the repository root, start both development servers with:

```bash
npm run dev
```

The root script runs the frontend and backend concurrently and stops the other process if one fails.

| Service | Local address |
| --- | --- |
| Frontend | http://localhost:5173 |
| Backend API | http://localhost:5000/api |
| Health check | http://localhost:5000/api/health |

Run either workspace independently when needed:

```bash
npm run frontend   # Vite development server
npm run backend    # Express API in Node watch mode
```

The backend also has a production-style start script. The root `npm start` runs the frontend Vite preview and backend start processes concurrently, but it does not build the frontend first. Run `npm run build` before using that command. This is a local preview/start convenience and does not by itself configure a production deployment.

## Database

CampusConnect uses SQLite through `better-sqlite3`. On backend startup, `backend/src/db/init.js` applies the schema, removes expired revoked-token records, and creates the initial administrator if one does not already exist. If `SEED_DEMO_DATA=true`, it also invokes the demo seed routine. The backend package exposes `npm run init-db` and `npm run seed` for explicit initialization and seeding. The source contains schema application and seed scripts rather than a separate migrations directory.

The default database file is `backend/data/campusconnect.db`. SQLite writes persist in that file between restarts. Back it up while the application is stopped, or use a SQLite-aware backup method to account for write-ahead-log files.

## Authentication and roles

All roles use the shared login endpoint and JWT-backed sessions. Passwords are hashed with bcrypt, protected routes check authorization on the server, and teacher/HOD accounts created with temporary credentials are required to change their password at first login.

- **Student** can manage their own profile and password, view relevant announcements and notifications, join clubs, and register for events.
- **Teacher** can use profile and notification features and perform authorized teaching/announcement actions. Department scope is enforced where applicable.
- **HOD** can manage department-scoped students, teachers, announcements, clubs, and events, and access department dashboard information.
- **Admin** can manage users and departments across the college, view system dashboard statistics, and access administrative activity logs.

Exact access depends on the route authorization and record scope implemented by the API.

## Implemented features

### Student

- Profile and password management
- Relevant announcements and notifications
- Club membership and event registration

### Teacher

- Profile and password management
- Authorized announcement actions and department dashboard access
- Notifications

### HOD

- Department-level student and teacher management
- Department announcements, clubs, and events
- Department dashboard and notifications

### Admin

- College-wide user and department management
- Account activation and deactivation
- System dashboard statistics and audit log access

### Shared platform

- Common role-aware authentication, protected routes, and backend authorization
- Announcements with audience targeting and expiry/priority fields
- Club membership and event registration workflows
- Notifications with unread counts and read/delete actions
- API validation and backend automated tests

## Testing and build

Run the backend Node.js test suite and frontend production build from the root:

```bash
npm test
npm run build
```

The backend package also exposes `npm run test --workspace=backend`, and the frontend package exposes `npm run build --workspace=frontend`. No lint script is currently defined in the root or workspace package manifests.

## Remaining Development

### Implemented

The implemented features are listed above. The backend test suite and frontend build commands exist. Their presence does not certify production readiness or complete end-to-end browser verification.

### Partially implemented or requiring verification

- Email or SMS delivery for account activation is not configured in the inspected environment templates. Verify delivery workflows before relying on them.
- Upload directory exists, but production storage behavior and upload workflows require deployment-specific verification.
- Interactive browser behavior and production security settings require end-to-end verification.

### Planned future enhancements

These capabilities were not found as complete application workflows in the inspected source and should be treated as future work:

- Attendance management
- Timetable management
- Assignment management
- Internal marks management
- Placement management
- AI-powered college assistant
- Advanced academic analytics
- Production deployment, monitoring, and operational backup automation

## Deployment

Development uses `npm run dev`, Vite's development server, and the API proxy. Production deployment requires a built frontend (`npm run build`) hosted on a static hosting service or web server, plus a separately hosted Node.js backend configured to serve the API. Configure `VITE_API_URL` for the deployed API and set the backend `CORS_ORIGIN` to the deployed frontend origin.

Set production environment variables through the hosting provider's secret configuration. Use a strong `JWT_SECRET`, secure administrator credentials, `NODE_ENV=production`, and `COOKIE_SECURE=true` when HTTPS is enabled. SQLite requires a host with durable storage. Persist and back up the configured database file, and account for SQLite write-ahead-log behavior. The root `npm start` preview command is not a substitute for a production hosting, TLS, process supervision, or backup plan.
