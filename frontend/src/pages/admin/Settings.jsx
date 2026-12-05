import { useState } from 'react'
import { Pencil, RotateCcw } from 'lucide-react'
import PageHeader from '../../components/PageHeader'
import ProfileCard from '../../components/ProfileCard'
import Panel from '../../components/Panel'
import Modal from '../../components/Modal'
import RecordForm from '../../components/RecordForm'
import ConfirmationDialog from '../../components/ConfirmationDialog'
import { useAuth } from '../../context/AuthContext'
import { useData } from '../../context/DataContext'

export default function Settings() {
  const { user } = useAuth()
  const { run } = useData()
  const [editing, setEditing] = useState(false)
  const [resetting, setResetting] = useState(false)
  return (
    <>
      <PageHeader title="Settings" subtitle="Your account and demo data">
        <button className="btn btn-gold" onClick={() => setEditing(true)}><Pencil size={16} />Edit profile</button>
      </PageHeader>
      <ProfileCard user={user} />
      <Panel title="Demo data">
        <p className="muted">Restore the original sample records. All changes made in this browser will be lost.</p>
        <button className="btn btn-danger-outline" onClick={() => setResetting(true)}><RotateCcw size={15} />Reset demo data</button>
      </Panel>
      {editing && (
        <Modal title="Edit profile" onClose={() => setEditing(false)}>
          <RecordForm initial={user} onCancel={() => setEditing(false)}
            fields={[{ name: 'name', label: 'Name' }, { name: 'designation', label: 'Designation' }, { name: 'email', label: 'Email', type: 'email' }, { name: 'phone', label: 'Phone', type: 'tel' }]}
            onSubmit={async (v) => { if (await run((s) => s.saveRecord('admins', { ...v, id: user.id }, user), 'Profile updated')) setEditing(false) }} />
        </Modal>
      )}
      {resetting && <ConfirmationDialog title="Reset demo data" confirmLabel="Reset" message="Replace all records with the original sample data?"
        onConfirm={() => run((s) => s.resetDemoData(), 'Demo data restored')} onClose={() => setResetting(false)} />}
    </>
  )
}
