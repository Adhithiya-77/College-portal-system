import { useEffect, useState } from 'react'
import { CheckCheck, ClipboardCheck } from 'lucide-react'
import { fetchAttendanceLeave } from '../services/dataService'

export function LeaveBadge({ indicator }) {
  if (!indicator) return null
  return <> <span className={`badge ${indicator === 'On Duty' ? 'badge-green' : 'badge-gold'}`}>{indicator}</span></>
}

export function LeaveTotals({ totals }) {
  if (totals.approvedLeaveDays == null) return null
  return (
    <p className="muted">
      Recorded days with approved leave <strong>{totals.approvedLeaveDays}</strong>
      {' · '}On Duty <strong>{totals.onDutyDays}</strong>
    </p>
  )
}

// Defaults apply only to unflagged people. Changing date or class discards prior choices.
export function useAttendanceLeave(date, classId, people) {
  const [result, setResult] = useState(null)
  const [choices, setChoices] = useState({})
  const [version, setVersion] = useState(0)
  const refresh = () => setVersion(v => v + 1)

  useEffect(() => {
    let current = true
    setResult(null)
    setChoices({})
    if (!date || classId === '') return
    fetchAttendanceLeave(date, classId).then(rows => {
      if (current) setResult({ date, classId, version, indicators: new Map(rows.map(r => [r.userId, r.indicator])) })
    }).catch(error => {
      if (current) setResult({ date, classId, version, error: error.message })
    })
    return () => { current = false }
  }, [date, classId, version])

  const loaded = result?.date === date && result?.classId === classId && result?.version === version
  const ready = loaded && !!result.indicators
  const indicator = id => ready && result.indicators.get(id)
  const status = id => ready ? choices[id] || (indicator(id) ? '' : 'present') : ''
  const incomplete = people.some(p => !status(p.id))
  const markAllPresent = () => {
    // Reset to the Present default while retaining explicit choices for leave and OD.
    setChoices(prev => Object.fromEntries(Object.entries(prev).filter(([id]) => indicator(id))))
  }

  return {
    indicator, refresh,
    record: id => ({ status: status(id), automatic: !choices[id] }),
    controls: (loading, confirm) => {
      if (!date) return <span role="alert">Choose an attendance date.</span>
      if (loaded && result.error) return <div className="alert" role="alert">{result.error} <button className="btn btn-sm" onClick={refresh}>Retry</button></div>
      if (loading || !ready) return <span role="status">Checking approved leave…</span>
      return (
        <div className="actions" style={{ marginLeft: 'auto', alignItems: 'center' }}>
          {incomplete && <span role="status">Select Present or Absent for each leave or OD entry.</span>}
          <button type="button" className="btn" onClick={markAllPresent}>
            <CheckCheck size={16} />Mark All Present
          </button>
          <button type="button" className="btn btn-gold" disabled={incomplete} onClick={confirm}>
            <ClipboardCheck size={16} />Submit Attendance
          </button>
        </div>
      )
    },
    buttons: id => (
      <div className="actions">
        {['present', 'absent'].map(value => {
          const active = status(id) === value
          const variant = value === 'present' ? (active ? 'btn-gold' : '') : (active ? 'btn-danger' : 'btn-danger-outline')
          return (
            <button key={value} type="button" disabled={!ready} aria-pressed={active} className={'btn btn-sm ' + variant}
              onClick={() => setChoices(prev => ({ ...prev, [id]: value }))}>
              {value === 'present' ? 'Present' : 'Absent'}
            </button>
          )
        })}
      </div>
    ),
  }
}
