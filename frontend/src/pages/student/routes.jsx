import { Bell, CalendarCheck, CalendarDays, ClipboardCheck, LayoutDashboard, Megaphone, Shapes, UserRound } from 'lucide-react'
import StudentDashboard from './StudentDashboard'
import StudentAttendance from './StudentAttendance'
import ClubActivities from './ClubActivities'
import StudentEvents from './StudentEvents'
import AnnouncementManager from '../../components/management/AnnouncementManager'
import NotificationsPage from '../NotificationsPage'
import ProfilePage from '../ProfilePage'

export default [
  { path: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, element: <StudentDashboard /> },
  { path: 'attendance', label: 'My Attendance', icon: ClipboardCheck, element: <StudentAttendance /> },
  { path: 'announcements', label: 'Announcements', icon: Megaphone, element: <AnnouncementManager /> },
  { path: 'clubs', label: 'Club Activities', icon: Shapes, element: <ClubActivities /> },
  { path: 'events', label: 'Upcoming Events', icon: CalendarDays, element: <StudentEvents key="all" /> },
  { path: 'registrations', label: 'My Registrations', icon: CalendarCheck, element: <StudentEvents key="mine" mine /> },
  { path: 'notifications', label: 'Notifications', icon: Bell, element: <NotificationsPage /> },
  { path: 'profile', label: 'My Profile', icon: UserRound, element: <ProfilePage /> },
]
