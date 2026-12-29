import { useState } from 'react'
import Modal from './Modal'
import FormInput from './FormInput'
import { ROLES } from '../data/constants'
import { formatDate } from '../services/access'

export const leaveTypes = ['Medical Leave', 'Personal Leave', 'Emergency Leave', 'On Duty (OD)', 'Other']
  .map(value => ({ value, label: value }))

function validDate(date) {
  return /^\d{4}-\d{2}-\d{2}$/.test(date) && !date.startsWith('0000-') &&
    Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0, 10) === date
}

export function ApplicationDialog({ user, db, history, onSubmit, onClose, busy }) {
  const [form, setForm] = useState({ leaveType: '', startDate: '', endDate: '', reason: '' })
  const [errors, setErrors] = useState({})
  const { startDate, endDate } = form
  const days = validDate(startDate) && validDate(endDate) && endDate >= startDate
    ? 1 + (Date.parse(endDate) - Date.parse(startDate)) / 86400000 : 0
  const department = db.departments.find(d => d.id === user.departmentId)
  const identity = [user.name, user.loginId, ROLES[user.role], department?.name, user.role === 'student' && db.classes[0]?.name]

  function field(name) {
    return {
      name, value: form[name], required: true, error: errors[name], disabled: busy,
      onChange: (key, value) => {
        setForm({ ...form, [key]: value })
        const next = { ...errors, [key]: '', general: '' }
        if (key === 'startDate' || key === 'endDate') {
          next.startDate = ''
          next.endDate = ''
        }
        setErrors(next)
      },
    }
  }

  function submit(event) {
    event.preventDefault()
    const issues = {}
    if (!leaveTypes.some(t => t.value === form.leaveType)) issues.leaveType = 'Select a leave type.'
    if (!validDate(startDate)) issues.startDate = 'Enter a valid start date.'
    if (!validDate(endDate)) issues.endDate = 'Enter a valid end date.'
    if (!issues.startDate && !issues.endDate) {
      if (!days) issues.endDate = 'To date must be on or after the from date.'
      else if (history.some(r => ['pending', 'approved'].includes(r.status) && r.startDate <= endDate && r.endDate >= startDate)) {
        issues.startDate = 'These dates overlap a pending or approved request.'
      }
    }
    if (!form.reason.trim()) issues.reason = 'Enter the reason for leave.'
    setErrors(issues)
    if (!Object.keys(issues).length) onSubmit(form, error => {
      const issue = error.response?.data?.errors?.[0]
      setErrors({ [issue?.path?.[0] || 'general']: issue?.message || error.message })
    })
  }

  return (
    <Modal title="Apply for Leave" onClose={onClose}>
      <form className="form-grid" onSubmit={submit} noValidate>
        <div className="wide muted">{identity.filter(Boolean).join(' · ')}</div>
        <FormInput {...field('leaveType')} type="select" label="Leave type" options={leaveTypes} wide />
        <FormInput {...field('startDate')} type="date" label="From date" />
        <FormInput {...field('endDate')} type="date" label="To date" min={startDate || undefined} />
        <output className="wide" aria-live="polite">
          {days ? <strong>{days} calendar {days === 1 ? 'day' : 'days'}</strong> : 'Select both dates to calculate calendar days.'}
        </output>
        <FormInput {...field('reason')} type="textarea" label="Reason for leave" />
        {errors.general && <div className="wide alert" role="alert">{errors.general}</div>}
        <div className="wide form-actions">
          <button type="button" className="btn" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="submit" className="btn btn-gold" disabled={busy}>{busy ? 'Submitting…' : 'Submit'}</button>
        </div>
      </form>
    </Modal>
  )
}

export function RequestDialog({ row, canReview, onDecision, onClose, busy }) {
  const [remarks, setRemarks] = useState('')
  const [error, setError] = useState('')
  function decide(action) {
    if (action === 'reject' && !remarks.trim()) {
      setError('Enter your reason for rejecting this request.')
      return
    }
    onDecision(action, { remarks: remarks.trim() })
  }

  return (
    <Modal title={canReview ? 'Review Leave Request' : 'Leave Details'} onClose={onClose}>
      <div style={{ overflowWrap: 'anywhere' }}>
        <strong>{row.applicantName} · {row.loginId}</strong>
        <div className="muted">{[ROLES[row.role], row.departmentName, row.className].filter(Boolean).join(' · ')}</div>
        <p><strong>{row.leaveType}</strong> · {formatDate(row.startDate)} – {formatDate(row.endDate)} ({row.days} {row.days === 1 ? 'day' : 'days'})</p>
        <p className="muted">Applied {new Date(row.createdAt).toLocaleString('en-IN')} · {row.status}</p>
        <h3>Reason for leave</h3>
        <p style={{ whiteSpace: 'pre-wrap' }}>{row.reason}</p>
        {row.reviewedAt && <>
          <h3>Reviewed by {row.reviewerName}</h3>
          <small>{new Date(row.reviewedAt).toLocaleString('en-IN')}</small>
          <p style={{ whiteSpace: 'pre-wrap' }}>{row.reviewRemarks || 'No remarks provided.'}</p>
        </>}
      </div>
      {canReview && (
        <FormInput name="remarks" type="textarea" label="Remarks (required for rejection)" value={remarks}
          onChange={(_, value) => {
            setRemarks(value)
            setError('')
          }} disabled={busy} error={error} />
      )}
      <div className="form-actions actions">
        <button className="btn" onClick={onClose} disabled={busy}>{canReview ? 'Cancel' : 'Close'}</button>
        {canReview && <>
          <button className="btn btn-danger" onClick={() => decide('reject')} disabled={busy}>Reject</button>
          <button className="btn btn-gold" onClick={() => decide('approve')} disabled={busy}>Approve</button>
        </>}
      </div>
    </Modal>
  )
}
