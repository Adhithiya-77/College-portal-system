<div align="center">

<img src="https://capsule-render.vercel.app/api?type=waving&color=gradient&customColorList=6,11,20&height=200&section=header&text=CampusConnect&fontSize=60&fontColor=ffffff&animation=fadeIn&fontAlignY=38&desc=College%20Management%20%26%20Communication%20Portal&descAlignY=58&descSize=20" alt="CampusConnect banner" />

<a href="https://git.io/typing-svg">
  <img src="https://readme-typing-svg.demolab.com?font=Fira+Code&weight=600&size=20&pause=1000&color=6C63FF&center=true&vCenter=true&width=640&lines=🎓+One+portal+for+the+whole+campus;📢+Announcements,+Clubs+%26+Events;🔐+Secure+role-based+access;⚡+React+%2B+Node.js+%2B+SQLite" alt="Typing animation" />
</a>

<br/>

![React](https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
![Vite](https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express-000000?style=for-the-badge&logo=express&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-003B57?style=for-the-badge&logo=sqlite&logoColor=white)
![JWT](https://img.shields.io/badge/JWT-000000?style=for-the-badge&logo=jsonwebtokens&logoColor=white)

</div>

---

## 📖 About

**CampusConnect** is a full-stack web portal that brings students, teachers, HODs and administrators together in one place. It replaces scattered notices and manual paperwork with a single, secure platform for announcements, clubs, events and user management, with each role getting its own dashboard and permissions.

---

## 👥 Roles

| Role | What they can do |
|---|---|
| 🎒 **Student** | View announcements, join clubs, register for events, get notifications, manage profile |
| 👩‍🏫 **Teacher** | Manage department students, publish announcements |
| 🧑‍💼 **HOD** | Manage department students, teachers, announcements, clubs and events |
| 🛡️ **Admin** | Full control: departments, all users, announcements, clubs, events, audit logs |

---

## ✨ Features

- 🔐 **Authentication:** single login for all roles, JWT sessions, bcrypt hashing, logout token revocation, forced password change on first login
- 🎒 **Student management:** create, search, filter, activate via secure single-use tokens
- 👩‍🏫 **Teacher & HOD management:** create accounts with temporary passwords, assign to departments
- 🏛️ **Department & admin tools:** department management, activation/deactivation, dashboard stats, audit logs
- 📢 **Announcements:** college-wide or department-specific, year/section targeting, priority and expiry
- 🎭 **Clubs:** create clubs, join/leave, member lists, duplicate-membership prevention
- 🎉 **Events:** registration with deadlines, capacity limits, cancellation, upcoming/completed views
- 🔔 **Notifications:** per-user alerts, unread count, mark as read (single/all), delete
- 🛡️ **Security:** role + department-level access control, Zod validation, Helmet, CORS, rate limiting, parameterized SQL

---

## 🧰 Tech Stack

| Layer | Technologies |
|---|---|
| 🎨 Frontend | React, Vite, React Router DOM, Axios, CSS3 |
| ⚙️ Backend | Node.js, Express.js |
| 🗄️ Database | SQLite (better-sqlite3) |
| 🔒 Security | JWT, bcrypt, Zod, Helmet, express-rate-limit, dotenv |

---

## 📁 Structure

```text
CampusConnect/
├── frontend/   # React + Vite app (pages, components, context, services)
├── backend/    # Express API (routes, middleware, services, db, tests)
└── README.md
```

---

## 🚀 Getting Started

**Prerequisites:** Node.js, npm, Git

**1️⃣ Clone the repo**
```bash
git clone YOUR_GITHUB_REPOSITORY_URL
cd CampusConnect
```

**2️⃣ Set up the backend**
```bash
cd backend
npm install
cp .env.example .env     # then fill in PORT, JWT secret, DB path, admin credentials
npm run init-db          # creates the SQLite database + migrations
npm run dev              # runs at http://localhost:5000
```

**3️⃣ Set up the frontend** (new terminal)
```bash
cd frontend
npm install
npm run dev              # runs at http://localhost:5173
```
> 💡 Make sure mock mode is disabled in the frontend `.env` so it talks to the backend.

**4️⃣ Open** 👉 `http://localhost:5173`

---

## 🧪 Testing

```bash
cd backend && npm test             # API tests
cd ../frontend && npm run build    # production build check
```

---

## 📊 Status

| Area | Status |
|---|---|
| Frontend, backend, database, auth, all modules | ✅ Done |
| Automated backend tests | ✅ Done |
| Browser verification | ⏳ Pending |
| Email/SMS integration | ⏳ Pending |
| Production deployment | ⏳ Pending |

---

## 🔮 Roadmap

📧 Email/SMS activation · ⚡ Real-time notifications · 📎 File uploads · 📈 Analytics · 🗓️ Attendance & timetable · 📚 Study materials · ☁️ Cloud deployment

---

<div align="center">

📄 Academic & portfolio project · License to be added

**🎓 CampusConnect: Connecting Students, Faculty and Administration**

<img src="https://capsule-render.vercel.app/api?type=waving&color=gradient&customColorList=6,11,20&height=100&section=footer" alt="footer" />

</div>