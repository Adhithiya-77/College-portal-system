import { Bell, CalendarDays, GraduationCap, LayoutDashboard, Megaphone, Presentation, Shapes, UserRound } from 'lucide-react'
import HodDashboard from './HodDashboard'
import PeopleManager from '../../components/management/PeopleManager'
import AnnouncementManager from '../../components/management/AnnouncementManager'
import ClubManager from '../../components/management/ClubManager'
import EventManager from '../../components/management/EventManager'
import NotificationsPage from '../NotificationsPage'
import ProfilePage from '../ProfilePage'

export default [
  { path: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, element: <HodDashboard /> },
  { path: 'students', label: 'Student Management', icon: GraduationCap, element: <PeopleManager key="students" type="students" /> },
  { path: 'teachers', label: 'Teacher Management', icon: Presentation, element: <PeopleManager key="teachers" type="teachers" /> },
  { path: 'announcements', label: 'Announcements', icon: Megaphone, element: <AnnouncementManager mode="manage" canCreate /> },
  { path: 'clubs', label: 'Club Management', icon: Shapes, element: <ClubManager /> },
  { path: 'events', label: 'Event Management', icon: CalendarDays, element: <EventManager /> },
  { path: 'notifications', label: 'Notifications', icon: Bell, element: <NotificationsPage /> },
  { path: 'profile', label: 'My Profile', icon: UserRound, element: <ProfilePage /> },
]
