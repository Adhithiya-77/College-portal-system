import { lazy } from 'react'
import { CalendarRange, BookOpen, Bell, ClipboardCheck, FileText, GraduationCap, LayoutDashboard, Megaphone, UserRound } from 'lucide-react'
import TeacherDashboard from './TeacherDashboard'
import TeacherClassAttendance from './TeacherClassAttendance'
import PeopleManager from '../../components/management/PeopleManager'
import AnnouncementManager from '../../components/management/AnnouncementManager'
import NotificationsPage from '../NotificationsPage'
import ProfilePage from '../ProfilePage'

const MySubjects = lazy(() => import('./MySubjects'))

const LeaveManagement = lazy(() => import('../LeaveManagement'))

export default [
  { path: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, element: <TeacherDashboard /> },
  { path: 'my-subjects', label: 'My Subjects', icon: BookOpen, element: <MySubjects /> },
  { path: 'students', label: 'Student Management', icon: GraduationCap, element: <PeopleManager key="students" type="students" /> },
  { path: 'my-class', label: 'My Class & Attendance', icon: ClipboardCheck, element: <TeacherClassAttendance /> },
  { path: 'leave', label: 'Leave Management', icon: CalendarRange, element: <LeaveManagement /> },
  { path: 'announcements', label: 'Announcements', icon: Megaphone, element: <AnnouncementManager key="all" canCreate /> },
  { path: 'my-announcements', label: 'My Announcements', icon: FileText, element: <AnnouncementManager key="mine" mode="mine" canCreate title="My Announcements" /> },
  { path: 'notifications', label: 'Notifications', icon: Bell, element: <NotificationsPage /> },
  { path: 'profile', label: 'My Profile', icon: UserRound, element: <ProfilePage /> },
]
