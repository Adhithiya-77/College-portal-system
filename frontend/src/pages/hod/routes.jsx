import { lazy } from 'react'
import { CalendarRange, BookOpen, BarChart3, Bell, BookOpenCheck, CalendarDays, ClipboardCheck, GraduationCap, LayoutDashboard, Megaphone, Presentation, Shapes, UserRound } from 'lucide-react'
const ClassManagement = lazy(() => import('./ClassManagement'))
const TeacherAttendance = lazy(() => import('./TeacherAttendance'))
const HodAttendanceReports = lazy(() => import('./HodAttendanceReports'))
const PeopleManager = lazy(() => import('../../components/management/PeopleManager'))
const AnnouncementManager = lazy(() => import('../../components/management/AnnouncementManager'))
const ClubManager = lazy(() => import('../../components/management/ClubManager'))
const EventManager = lazy(() => import('../../components/management/EventManager'))
const NotificationsPage = lazy(() => import('../NotificationsPage'))
const ProfilePage = lazy(() => import('../ProfilePage'))

const SubjectManagement = lazy(() => import('./SubjectManagement'))
const HodDashboard = lazy(() => import('./HodDashboard'))

const LeaveManagement = lazy(() => import('../LeaveManagement'))

export default [
  { path: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, element: <HodDashboard /> },
  { path: 'subjects', label: 'Subject Management', icon: BookOpen, element: <SubjectManagement /> },
  { path: 'students', label: 'Student Management', icon: GraduationCap, element: <PeopleManager key="students" type="students" /> },
  { path: 'teachers', label: 'Teacher Management', icon: Presentation, element: <PeopleManager key="teachers" type="teachers" /> },
  { path: 'classes', label: 'Class Management', icon: BookOpenCheck, element: <ClassManagement /> },
  { path: 'teacher-attendance', label: 'Teacher Attendance', icon: ClipboardCheck, element: <TeacherAttendance /> },
  { path: 'leave', label: 'Leave Management', icon: CalendarRange, element: <LeaveManagement /> },
  { path: 'attendance-reports', label: 'Attendance Reports', icon: BarChart3, element: <HodAttendanceReports /> },
  { path: 'announcements', label: 'Announcements', icon: Megaphone, element: <AnnouncementManager mode="manage" canCreate /> },
  { path: 'clubs', label: 'Club Management', icon: Shapes, element: <ClubManager /> },
  { path: 'events', label: 'Event Management', icon: CalendarDays, element: <EventManager /> },
  { path: 'notifications', label: 'Notifications', icon: Bell, element: <NotificationsPage /> },
  { path: 'profile', label: 'My Profile', icon: UserRound, element: <ProfilePage /> },
]
