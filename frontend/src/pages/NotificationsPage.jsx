import PageHeader from '../components/PageHeader'
import NotificationPanel from '../components/NotificationPanel'

export default function NotificationsPage() {
  return (
    <>
      <PageHeader title="Notifications" subtitle="Updates addressed to you" />
      <div className="card pad"><NotificationPanel /></div>
    </>
  )
}
