import { useState } from 'react'
import { useAuth } from '../../features/auth/AuthContext'
import { useData } from '../../context/DataContext'

// Shared add/edit/delete dialog state for the management screens.
export function useCrud(collection, noun) {
  const { user } = useAuth()
  const { db, run } = useData()
  const [editing, setEditing] = useState(null) // {} = new record
  const [deleting, setDeleting] = useState(null)

  const save = async (record, onSaved, onError) => {
    const ok = await run((s) => s.saveRecord(collection, record, user, onSaved), `${noun} ${record.id ? 'updated' : 'added'}`, onError)
    if (ok) setEditing(null)
    return ok
  }
  const remove = () => run((s) => s.removeRecord(collection, deleting.id, user), `${noun} deleted`)

  return { user, db, run, editing, setEditing, deleting, setDeleting, save, remove }
}

export const deptOptions = (db) => db.departments.map((d) => ({ value: d.id, label: d.code }))

export const matches = (query, ...values) => values.join(' ').toLowerCase().includes(query.trim().toLowerCase())
