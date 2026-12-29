import { useState } from 'react'
import { GraduationCap, Plus } from 'lucide-react'
import AcademicData, { allocationColumns, column, termName } from '../../components/academics/AcademicData'
import PageHeader from '../../components/PageHeader'
import StatCard from '../../components/StatCard'
import Modal from '../../components/Modal'
import RecordForm from '../../components/RecordForm'
import ConfirmationDialog from '../../components/ConfirmationDialog'
import DataTable from '../../components/DataTable'
import SearchBar from '../../components/SearchBar'
import { formatDate } from '../../services/access'
import { calendarErrors, dateBounds, splitTerms } from '../../utils/academicCalendar'
import Progression from './Progression'
import SubjectManagement from '../hod/SubjectManagement'

const dateFields = [
  ['startDate','Year starts'], ['endDate','Year ends'],
  ['firstStart','First Term starts'], ['firstEnd','First Term ends'],
  ['secondStart','Second Term starts'], ['secondEnd','Second Term ends'],
].map(([name, label]) => ({
  name, label, type: 'date', inputProps: values => ({ required: true, ...dateBounds(values)[name] }),
}))
const dates = (a, b) => formatDate(a) + ' – ' + formatDate(b)

function Calendar({ years, active, save }) {
  const [editing, setEditing] = useState(null)
  const [activation, setActivation] = useState(null)
  const closed = y => active && y.endDate < active.startDate
  const termColumn = (number, prefix) => column(prefix, termName(number), y => <>
    {dates(y[prefix + 'Start'], y[prefix + 'End'])}
    <div>{y.activeTerm === number ? <span className="badge badge-green">Active</span>
      : closed(y) || y.activeTerm > number ? <span className="muted">Closed</span>
        : <button className="link-btn" onClick={() => setActivation({ year: y, term: number })}>Activate {termName(number)}</button>}</div>
  </>)
  return <>
    <div className="toolbar">
      <button className="btn btn-gold" onClick={() => setEditing({})}><Plus size={16} />Add academic year</button>
    </div>
    <DataTable rows={[...years].reverse()} emptyTitle="Create an academic year and configure both terms to begin"
      columns={[
        column('name', 'Academic year', y => <><strong>{y.name}</strong><div>{dates(y.startDate, y.endDate)}</div></>),
        column('status', 'Status', y => y.activeTerm ? 'Active' : closed(y) ? 'Closed' : 'Planned'),
        termColumn(1, 'first'), termColumn(2, 'second'),
      ]}
      actions={y => !closed(y) && <button className="btn btn-sm" onClick={() => setEditing(y)}>Edit dates</button>} />
    {editing && <Modal title={editing.id ? 'Edit academic year' : 'Add academic year'} onClose={() => setEditing(null)}>
      <RecordForm initial={editing} validate={calendarErrors} fields={[
        { name:'name', label:'Academic year name', wide:true, hint:'Use the college calendar label, such as 2026–2027.' },
        ...dateFields.map(f => ({ ...f, disabled: editing.activeTerm === 2 && f.name.startsWith('first') })),
      ]} onCancel={() => setEditing(null)} onSubmit={async (values, showFieldErrors) => {
        if (await save(editing.id ? 'put' : 'post', editing.id ? 'years/' + editing.id : 'years',
          values, 'Academic year saved', showFieldErrors)) setEditing(null)
      }}>
        {(values, update) => editing.activeTerm !== 2 && <div className="field wide">
          <button type="button" className="btn" disabled={!splitTerms(values)}
            onClick={() => update(splitTerms(values))}>Auto-fill Term Dates</button>
          <small>This replaces both term ranges with two nearly equal periods. You can adjust the dates before saving.</small>
        </div>}
      </RecordForm>
    </Modal>}
    {activation && <ConfirmationDialog title={'Activate ' + termName(activation.term) + ' · ' + activation.year.name}
      message="Students without an allocation will enter this term. Existing allocations stay unchanged until progression. Earlier terms become read-only."
      confirmLabel="Activate term" onClose={() => setActivation(null)}
      onConfirm={() => save('post', 'years/' + activation.year.id + '/activate', { term: activation.term, confirmed: true }, 'Term activated')} />}
  </>
}

function History({ records, history }) {
  const [query, setQuery] = useState('')
  const matches = r => [r.registerNo,r.name,r.department,r.academicYear].join(' ').toLowerCase().includes(query.toLowerCase())
  const student = column('registerNo', 'Student', r => r.registerNo + ' · ' + r.name)
  return <>
    <div className="toolbar"><SearchBar value={query} onChange={setQuery} placeholder="Student, year or department" /></div>
    <h2 className="section-title">Progression history</h2>
    <DataTable key={'moves' + query} rows={history.filter(matches)} emptyTitle="No matching progression history" columns={[
      student, column('department', 'Dept'), column('type', 'Action'),
      column('academicYear', 'From', r => [r.academicYear,'Sem ' + r.semester,r.className].join(' · ')),
      column('targetYear', 'To', r => r.targetYear ? [r.targetYear,'Sem ' + r.targetSemester,r.targetClass].join(' · ') : 'Graduated'),
      column('performedBy', 'Admin'), column('performedAt', 'Recorded', r => new Date(r.performedAt).toLocaleString()),
    ]} />
    <h2 className="section-title">Student academic records</h2>
    <DataTable key={'records' + query} rows={records.filter(matches)} columns={[student,...allocationColumns]} emptyTitle="No matching allocations" />
  </>
}

export default function AcademicManagement() {
  const [tab, setTab] = useState('Calendar')
  return <AcademicData path="overview">{(data, save) => {
    const active = data.years.find(y => y.activeTerm)
    return <>
      <PageHeader title="Academic Management" subtitle={active
        ? [active.name, 'Active', termName(active.activeTerm), active.activeTerm === 1
          ? dates(active.firstStart, active.firstEnd) : dates(active.secondStart, active.secondEnd)].join(' · ')
        : 'No active academic year'} />
      <div className="stats">
        {data.semesters.map(r => <StatCard key={r.id} icon={GraduationCap} value={r.count}
          label={'Year ' + r.studyYear + ' · ' + (r.semester ? 'Semester ' + r.semester : 'No term')} />)}
      </div>
      <div className="tabs">
        {['Calendar','Progression','History','Subjects & faculty'].map(name => <button key={name}
          className={tab === name ? 'active' : ''} onClick={() => setTab(name)}>{name}</button>)}
      </div>
      {tab === 'Calendar' && <Calendar years={data.years} active={active} save={save} />}
      {tab === 'Progression' && <Progression years={data.years} records={data.records} save={save} />}
      {tab === 'History' && <History records={data.records} history={data.history} />}
      {tab === 'Subjects & faculty' && <SubjectManagement readOnly />}
    </>
  }}</AcademicData>
}
