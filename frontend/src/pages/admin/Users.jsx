import { useState } from 'react'
import PageHeader from '../../components/PageHeader'
import SearchBar from '../../components/SearchBar'
import FilterDropdown from '../../components/FilterDropdown'
import DataTable from '../../components/DataTable'
import ConfirmationDialog from '../../components/ConfirmationDialog'
import { matches } from '../../components/management/useCrud'
import { useAuth } from '../../context/AuthContext'
import { useData } from '../../context/DataContext'
import { ROLES } from '../../data/constants'
import { allUsers, deptCode } from '../../services/access'

export default function Users() {
  const { user: me } = useAuth()
  const { db, run } = useData()
  const [query, setQuery] = useState('')
  const [role, setRole] = useState('')
  const [target, setTarget] = useState(null)
  const rows = allUsers(db).filter((u) => matches(query, u.name, u.loginId, u.email) && (!role || u.role === role))

  const apply = (u) => run((s) => s.setUserActive(u, !u.active), `${u.name} ${u.active ? 'deactivated' : 'activated'}`)

  return (
    <>
      <PageHeader title="User Management" subtitle="Deactivated accounts cannot sign in" />
      <div className="toolbar">
        <SearchBar value={query} onChange={setQuery} placeholder="Search users" />
        <FilterDropdown label="Role" value={role} onChange={setRole} options={Object.entries(ROLES).map(([value, label]) => ({ value, label }))} />
      </div>
      <DataTable key={query + role} rows={rows} columns={[
        { key: 'name', label: 'Name', render: (u) => <><strong>{u.name}</strong><br /><small className="muted">{u.email}</small></> },
        { key: 'loginId', label: 'Login ID' },
        { key: 'role', label: 'Role', render: (u) => ROLES[u.role] },
        { key: 'dept', label: 'Department', render: (u) => (u.departmentId ? deptCode(db, u.departmentId) : '—') },
        { key: 'status', label: 'Status', render: (u) => <span className={`badge ${u.active ? 'badge-green' : 'badge-red'}`}>{u.active ? 'Active' : 'Inactive'}</span> },
      ]} actions={(u) => (
        <button className={`btn btn-sm ${u.active ? 'btn-danger-outline' : ''}`} disabled={u.id === me.id} title={u.id === me.id ? 'You cannot deactivate yourself' : undefined}
          onClick={() => (u.active ? setTarget(u) : apply(u))}>
          {u.active ? 'Deactivate' : 'Activate'}
        </button>
      )} />
      {target && <ConfirmationDialog title="Deactivate account" confirmLabel="Deactivate" message={`${target.name} will no longer be able to sign in.`} onConfirm={() => apply(target)} onClose={() => setTarget(null)} />}
    </>
  )
}
