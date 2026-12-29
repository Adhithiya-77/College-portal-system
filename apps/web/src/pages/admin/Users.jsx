import { useState } from 'react'
import { Copy, KeyRound } from 'lucide-react'
import PageHeader from '../../components/PageHeader'
import SearchBar from '../../components/SearchBar'
import FilterDropdown from '../../components/FilterDropdown'
import DataTable from '../../components/DataTable'
import Modal from '../../components/Modal'
import ConfirmationDialog from '../../components/ConfirmationDialog'
import { matches } from '../../components/management/useCrud'
import { useAuth } from '../../features/auth/AuthContext'
import { useData } from '../../context/DataContext'
import { ROLES } from '../../data/constants'
import { allUsers, deptCode } from '../../services/access'

export default function Users() {
  const { user: me } = useAuth()
  const { db, run } = useData()
  const [query, setQuery] = useState('')
  const [role, setRole] = useState('')
  const [target, setTarget] = useState(null)
  const [resetInfo, setResetInfo] = useState(null)
  const [copied, setCopied] = useState(false)
  const rows = allUsers(db).filter((u) => matches(query, u.name, u.loginId, u.email) && (!role || u.role === role))

  const apply = (u) => run((s) => s.setUserActive(u, !u.active), `${u.name} ${u.active ? 'deactivated' : 'activated'}`)

  const generateResetToken = async (u) => {
    await run(async (s) => {
      const info = await s.issueResetToken(u.id)
      setCopied(false)
      setResetInfo({
        name: u.name,
        loginId: info.loginId || u.loginId,
        token: info.resetToken,
        expiresAt: info.expiresAt,
      })
      return null
    })
  }

  const resetLink = resetInfo
    ? `${window.location.origin}/reset-password?token=${encodeURIComponent(resetInfo.token)}`
    : ''

  const copyResetLink = async () => {
    try {
      await navigator.clipboard.writeText(resetLink)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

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
        {
          key: 'status',
          label: 'Status',
          render: (u) =>
            u.accountStatus === 'pending' ? (
              <span className="badge badge-gold">Pending activation</span>
            ) : (
              <span className={`badge ${u.active ? 'badge-green' : 'badge-red'}`}>{u.active ? 'Active' : 'Inactive'}</span>
            ),
        },
      ]} actions={(u) => (
        <div className="row-actions">
          {u.id !== me.id && u.active && (
            <button className="icon-btn" title="Issue password reset token" aria-label={`Reset token for ${u.name}`} onClick={() => generateResetToken(u)}>
              <KeyRound size={16} />
            </button>
          )}
          <button className={`btn btn-sm ${u.active ? 'btn-danger-outline' : ''}`} disabled={u.id === me.id} title={u.id === me.id ? 'You cannot deactivate yourself' : undefined}
            onClick={() => (u.active ? setTarget(u) : apply(u))}>
            {u.active ? 'Deactivate' : 'Activate'}
          </button>
        </div>
      )} />
      {target && <ConfirmationDialog title="Deactivate account" confirmLabel="Deactivate" message={`${target.name} will no longer be able to sign in.`} onConfirm={() => apply(target)} onClose={() => setTarget(null)} />}
      {resetInfo && (
        <Modal title="Password Reset Token" onClose={() => setResetInfo(null)}>
          <p>
            Share this single-use reset token or link securely with <strong>{resetInfo.name}</strong> ({resetInfo.loginId}).
          </p>
          <div className="field wide">
            <label>Reset Token</label>
            <input readOnly value={resetInfo.token} onFocus={(e) => e.target.select()} />
            <small className="muted">Expires: {new Date(resetInfo.expiresAt).toLocaleString()} · Shown only once.</small>
          </div>
          <div className="field wide" style={{ marginTop: 12 }}>
            <label>Reset Link</label>
            <input readOnly value={resetLink} onFocus={(e) => e.target.select()} />
          </div>
          <div className="form-actions" style={{ marginTop: 16 }}>
            <button type="button" className="btn" onClick={copyResetLink}>
              <Copy size={15} />{copied ? 'Copied link' : 'Copy reset link'}
            </button>
            <button type="button" className="btn btn-gold" onClick={() => setResetInfo(null)}>Done</button>
          </div>
        </Modal>
      )}
    </>
  )
}
