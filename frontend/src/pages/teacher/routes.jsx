import { Bell, FileText, GraduationCap, LayoutDashboard, Megaphone, UserRound } from 'lucide-react'
import TeacherDashboard from './TeacherDashboard'
import PeopleManager from '../../components/management/PeopleManager'
import AnnouncementManager from '../../components/management/AnnouncementManager'
import NotificationsPage from '../NotificationsPage'
import ProfilePage from '../ProfilePage'

export default [
  { path: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, element: <TeacherDashboard /> },
  { path: 'students', label: 'Student Management', icon: GraduationCap, element: <PeopleManager key="students" type="students" /> },
  { path: 'announcements', label: 'Announcements', icon: Megaphone, element: <AnnouncementManager key="all" canCreate /> },
  { path: 'my-announcements', label: 'My Announcements', icon: FileText, element: <AnnouncementManager key="mine" mode="mine" canCreate title="My Announcements" /> },
  { path: 'notifications', label: 'Notifications', icon: Bell, element: <NotificationsPage /> },
  { path: 'profile', label: 'My Profile', icon: UserRound, element: <ProfilePage /> },
]
