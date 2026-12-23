import { BarChart3, Building2, CalendarDays, ClipboardCheck, GraduationCap, LayoutDashboard, Megaphone, Presentation, Settings as Cog, Shapes, UserCog, Users as UsersIcon } from 'lucide-react'
import AdminDashboard from './AdminDashboard'
import Departments from './Departments'
import HodAttendance from './HodAttendance'
import Users from './Users'
import Reports from './Reports'
import Settings from './Settings'
import PeopleManager from '../../components/management/PeopleManager'
import AnnouncementManager from '../../components/management/AnnouncementManager'
import ClubManager from '../../components/management/ClubManager'
import EventManager from '../../components/management/EventManager'
import NotificationsPage from '../NotificationsPage'

export default [
  { path: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, element: <AdminDashboard /> },
  { path: 'students', label: 'Student Management', icon: GraduationCap, element: <PeopleManager key="students" type="students" /> },
  { path: 'teachers', label: 'Teacher Management', icon: Presentation, element: <PeopleManager key="teachers" type="teachers" /> },
  { path: 'hods', label: 'HOD Management', icon: UserCog, element: <PeopleManager key="hods" type="hods" /> },
  { path: 'hod-attendance', label: 'HOD Attendance', icon: ClipboardCheck, element: <HodAttendance /> },
  { path: 'departments', label: 'Department Management', icon: Building2, element: <Departments /> },
  { path: 'announcements', label: 'Announcements', icon: Megaphone, element: <AnnouncementManager mode="manage" canCreate /> },
  { path: 'clubs', label: 'Club Management', icon: Shapes, element: <ClubManager /> },
  { path: 'events', label: 'Event Management', icon: CalendarDays, element: <EventManager /> },
  { path: 'users', label: 'User Management', icon: UsersIcon, element: <Users /> },
  { path: 'reports', label: 'Reports', icon: BarChart3, element: <Reports /> },
  { path: 'settings', label: 'Settings', icon: Cog, element: <Settings /> },
  // Reached from the bell icon; not listed in the sidebar.
  { path: 'notifications', label: 'Notifications', element: <NotificationsPage />, hidden: true },
]
