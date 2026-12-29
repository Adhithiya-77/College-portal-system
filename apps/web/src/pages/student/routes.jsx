import { lazy } from 'react'
import { CalendarRange, BookOpen, Bell, CalendarCheck, CalendarDays, ClipboardCheck, LayoutDashboard, Megaphone, Shapes, UserRound } from 'lucide-react'
const StudentDashboard = lazy(() => import('./StudentDashboard'))
const StudentAttendance = lazy(() => import('./StudentAttendance'))
const ClubActivities = lazy(() => import('./ClubActivities'))
const StudentEvents = lazy(() => import('./StudentEvents'))
const AnnouncementManager = lazy(() => import('../../components/management/AnnouncementManager'))
const NotificationsPage = lazy(() => import('../NotificationsPage'))
const ProfilePage = lazy(() => import('../ProfilePage'))

const MyAcademics = lazy(() => import('./MyAcademics'))

const LeaveManagement = lazy(() => import('../LeaveManagement'))

export default [
  { path: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, element: <StudentDashboard /> },
  { path: 'academics', label: 'My Academics', icon: BookOpen, element: <MyAcademics /> },
  { path: 'attendance', label: 'My Attendance', icon: ClipboardCheck, element: <StudentAttendance /> },
  { path: 'leave', label: 'Leave Management', icon: CalendarRange, element: <LeaveManagement /> },
  { path: 'announcements', label: 'Announcements', icon: Megaphone, element: <AnnouncementManager /> },
  { path: 'clubs', label: 'Club Activities', icon: Shapes, element: <ClubActivities /> },
  { path: 'events', label: 'Upcoming Events', icon: CalendarDays, element: <StudentEvents key="all" /> },
  { path: 'registrations', label: 'My Registrations', icon: CalendarCheck, element: <StudentEvents key="mine" mine /> },
  { path: 'notifications', label: 'Notifications', icon: Bell, element: <NotificationsPage /> },
  { path: 'profile', label: 'My Profile', icon: UserRound, element: <ProfilePage /> },
]
