import { useState } from 'react'
import { api } from '../../services/api'
import DataTable from '../../components/DataTable'
import Modal from '../../components/Modal'
import Panel from '../../components/Panel'
import SearchBar from '../../components/SearchBar'
import { column, termName } from '../../components/academics/AcademicData'

export default function Progression({ years, records, save }) {
  const active = years.find(y => y.activeTerm)
  const [source, setSource] = useState('')
  const [plan, setPlan] = useState(null)
  const [excluded, setExcluded] = useState([])
  const [search, setSearch] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [confirming, setConfirming] = useState(false)
  const [graduate, setGraduate] = useState(false)
  if (!active) return <Panel title="Academic Progression">Activate a term before previewing progression.</Panel>

  const cohorts = years.flatMap(year => [1, 2].map(term => ({
    key: year.id + '/' + term, year, term,
    count: records.filter(r => r.yearId === year.id && r.term === term && r.status === 'active').length,
  }))).filter(c => c.count || (c.year.id === active.id && c.term === active.activeTerm))
  const cohort = cohorts.find(c => c.key === source) || cohorts.find(c => c.count) || cohorts[0]
  const annual = cohort.term === 2
  const target = annual ? years.find(y => y.startDate > cohort.year.endDate) : cohort.year
  const request = { sourceYearId: cohort.year.id, term: cohort.term, targetYearId: target?.id }
  const selected = plan?.rows.filter(r => r.enabled && !excluded.includes(r.studentId)) || []
  const blocked = selected.filter(r => r.issue).length
  const graduates = selected.filter(r => r.graduating).length

  async function preview() {
    setBusy(true)
    setError('')
    setPlan(null)
    setSearch('')
    setExcluded([])
    try {
      const response = await api.post('/academics/progression/preview', request)
      setPlan(response.data)
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  async function confirm() {
    setBusy(true)
    const ok = await save('post', 'progression/confirm', {
      ...request, version: plan.version, excluded, confirmed: true, confirmGraduation: graduate,
    }, 'Academic progression completed')
    setBusy(false)
    setConfirming(false)
    setPlan(null)
    if (ok) setSource('')
    else setError('Progression was not completed. Review a fresh preview before retrying.')
  }

  return <>
    <Panel title="Academic Progression">
      <p className="muted">Active calendar · {active.name} · {termName(active.activeTerm)}. Students held back can be reviewed in their original term.</p>
      <div className="form-grid">
        <label className="field">Current academic year and term
          <select value={cohort.key} disabled={busy} onChange={e => { setSource(e.target.value); setPlan(null); setError('') }}>
            {cohorts.map(c => <option key={c.key} value={c.key}>{c.year.name} · {termName(c.term)} ({c.count})</option>)}
          </select>
        </label>
        <div className="field">Target academic year and term
          <strong>{target ? target.name + ' · ' + termName(annual ? 1 : 2) : 'Configure the next academic year first.'}</strong>
        </div>
      </div>
      <div className="form-actions">
        <button className="btn btn-gold" disabled={!target || busy} onClick={preview}>
          {busy ? 'Working…' : annual ? 'Preview academic year progression' : 'Preview semester progression'}
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
    </Panel>
    {plan && <>
      <h2 className="section-title">Review allocations</h2>
      <p role="status">{selected.length - blocked} eligible · {plan.rows.length - selected.length} excluded · {blocked} blocked · {graduates} graduating</p>
      <p className="muted">Exclude students who are repeating or ineligible. Inactive students stay in their current term.</p>
      <div className="toolbar">
        <SearchBar value={search} onChange={setSearch} placeholder="Student, register number or department" />
        <button className="btn" disabled={!blocked} onClick={() => setExcluded([...excluded, ...selected.filter(r => r.issue).map(r => r.studentId)])}>Exclude blocked students</button>
      </div>
      <DataTable key={search} rows={plan.rows.filter(r => [r.name, r.registerNo, r.department].join(' ').toLowerCase().includes(search.toLowerCase()))}
        emptyTitle="No students match this preview" columns={[
          column('registerNo', 'Student', r => r.registerNo + ' · ' + r.name),
          column('department', 'Dept'), column('section', 'Section'),
          column('semester', 'Semester', r => r.semester + ' → ' + (r.targetSemester || 'Graduate')),
          column('className', 'Current class', r => r.className || 'Unallocated'),
          column('targetClass', 'Target class', r => r.issue || r.targetClass || 'Graduation'),
          column('exclude', 'Exclude', r => <input type="checkbox" aria-label={'Exclude ' + r.registerNo}
            checked={!r.enabled || excluded.includes(r.studentId)} disabled={!r.enabled}
            onChange={e => setExcluded(e.target.checked ? [...excluded, r.studentId] : excluded.filter(id => id !== r.studentId))} />),
        ]} />
      {blocked > 0 && <p role="alert">Configure the missing classes or exclude affected students before continuing.</p>}
      <div className="form-actions"><button className="btn btn-gold" disabled={!selected.length || blocked > 0 || busy}
        onClick={() => { setGraduate(false); setConfirming(true) }}>Review and confirm</button></div>
    </>}
    {confirming && <Modal title="Confirm academic progression" onClose={() => !busy && setConfirming(false)}>
      <p>{plan.source.name} · {termName(plan.term)} → {plan.target.name} · {termName(plan.targetTerm)}</p>
      <p>Move {selected.length - graduates} students, graduate {graduates} and leave {plan.rows.length - selected.length} excluded.
        The calendar advances if the target is later than the active term.</p>
      {graduates > 0 && <label><input type="checkbox" checked={graduate} onChange={e => setGraduate(e.target.checked)} /> I confirm the {graduates} selected fourth-year students are eligible to graduate.</label>}
      <div className="form-actions">
        <button className="btn" disabled={busy} onClick={() => setConfirming(false)}>Cancel</button>
        <button className="btn btn-gold" disabled={busy || (graduates > 0 && !graduate)} onClick={confirm}>Confirm progression</button>
      </div>
    </Modal>}
  </>
}
