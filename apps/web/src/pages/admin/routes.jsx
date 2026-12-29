import { lazy } from 'react'
import { CalendarRange, BookOpen, BarChart3, Building2, CalendarDays, ClipboardCheck, GraduationCap, LayoutDashboard, Megaphone, Presentation, Settings as Cog, Shapes, UserCog, Users as UsersIcon } from 'lucide-react'
const Departments = lazy(() => import('./Departments'))
const HodAttendance = lazy(() => import('./HodAttendance'))
const Users = lazy(() => import('./Users'))
const Settings = lazy(() => import('./Settings'))
const PeopleManager = lazy(() => import('../../components/management/PeopleManager'))
const AnnouncementManager = lazy(() => import('../../components/management/AnnouncementManager'))
const ClubManager = lazy(() => import('../../components/management/ClubManager'))
const EventManager = lazy(() => import('../../components/management/EventManager'))
const NotificationsPage = lazy(() => import('../NotificationsPage'))

const AcademicManagement = lazy(() => import('./AcademicManagement'))
const AdminDashboard = lazy(() => import('./AdminDashboard'))
const Reports = lazy(() => import('./Reports'))

const LeaveManagement = lazy(() => import('../LeaveManagement'))

export default [
  { path: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, element: <AdminDashboard /> },
  { path: 'academics', label: 'Academic Management', icon: BookOpen, element: <AcademicManagement /> },
  { path: 'students', label: 'Student Management', icon: GraduationCap, element: <PeopleManager key="students" type="students" /> },
  { path: 'teachers', label: 'Teacher Management', icon: Presentation, element: <PeopleManager key="teachers" type="teachers" /> },
  { path: 'hods', label: 'HOD Management', icon: UserCog, element: <PeopleManager key="hods" type="hods" /> },
  { path: 'hod-attendance', label: 'HOD Attendance', icon: ClipboardCheck, element: <HodAttendance /> },
  { path: 'leave', label: 'Leave Management', icon: CalendarRange, element: <LeaveManagement /> },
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
