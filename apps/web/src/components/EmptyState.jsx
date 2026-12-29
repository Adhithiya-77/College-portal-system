import { Inbox } from 'lucide-react'

export default function EmptyState({ title = 'Nothing here yet', hint }) {
  return (
    <div className="empty">
      <Inbox size={30} />
      <strong>{title}</strong>
      {hint && <span>{hint}</span>}
    </div>
  )
}
