import { useState } from 'react'
import { BookOpen, BookOpenCheck, BookMinus, Plus, Users } from 'lucide-react'
import AcademicData, { column, options, semesterOptions, subjectColumns, yearOptions } from '../../components/academics/AcademicData'
import PageHeader from '../../components/PageHeader'
import FilterDropdown from '../../components/FilterDropdown'
import SearchBar from '../../components/SearchBar'
import StatCard from '../../components/StatCard'
import DataTable from '../../components/DataTable'
import EmptyState from '../../components/EmptyState'
import { useData } from '../../context/DataContext'
import { useAuth } from '../../features/auth/AuthContext'
import { YEARS } from '../../data/constants'
import SubjectDialogs from './SubjectDialogs'

function DepartmentSubjects({ department, readOnly, data, save }) {
  const active = data.years.find(y => y.activeTerm)
  const [year, setYear] = useState(active?.id || '')
  const [study, setStudy] = useState('')
  const [semester, setSemester] = useState('')
  const [type, setType] = useState('')
  const [status, setStatus] = useState('')
  const [search, setSearch] = useState('')
  const [dialog, setDialog] = useState(null)
  const open = (kind, row) => setDialog({ kind, row })
  const matches = r => (!type || r.type === type) && (r.code + ' ' + r.name).toLowerCase().includes(search.trim().toLowerCase())
  const inScope = r => (!year || year === r.yearId) && (!study || Number(study) === r.studyYear)
    && (!semester || Number(semester) === r.semester)
  const scope = data.offerings.filter(inScope)
  const offerings = scope.filter(r => matches(r) && (!status || (status === 'Assigned') === Boolean(r.teacherId)))
  const assigned = scope.filter(o => o.teacherId)
  const subjects = data.subjects.filter(matches)
  const workload = data.faculty.map(f => ({ ...f, count: data.workload.filter(w => w.teacherId === f.id && inScope(w))
    .reduce((total, w) => total + w.count, 0) }))
  const offer = subjectId => {
    const chosen = data.years.find(y => y.id === year)
    const planned = chosen && (!active || chosen.startDate > active.startDate)
    const closed = !planned && active?.activeTerm === 2 && Number(semester) % 2 === 1
    open('offer', {
      subjectId, yearId: planned ? year : active?.id || '',
      studyYear: study || (semester ? String(Math.ceil(Number(semester) / 2)) : ''),
      semester: closed ? '' : semester, teacherId:'',
    })
  }
  const details = row => <button className="btn btn-sm" onClick={() => open('details', row)}>Details</button>
  return <>
    <PageHeader title={readOnly ? department.name : 'Subject Management'} subtitle={readOnly ? 'Read-only department assignments' : department.name}>
      {!readOnly && <>
        <button className="btn" onClick={() => open('edit', {})}><Plus size={16} />Add subject</button>
        <button className="btn btn-gold" disabled={!data.years.length || !data.subjects.some(s => s.status === 'active')}
          onClick={() => offer('')}>Offer subject</button>
      </>}
    </PageHeader>
    <div className="stats">
      <StatCard label="Total subjects" value={data.subjects.length} icon={BookOpen} />
      <StatCard label="Assigned subjects" value={assigned.length} icon={BookOpenCheck} />
      <StatCard label="Unassigned subjects" value={scope.length - assigned.length} icon={BookMinus} />
      <StatCard label="Faculty assigned" value={new Set(assigned.map(r => r.teacherId)).size} icon={Users} />
    </div>
    <h2 className="section-title">Semester offerings</h2>
    <div className="toolbar">
      <FilterDropdown label="Academic year" options={yearOptions(data.years)} value={year} onChange={setYear} />
      <FilterDropdown label="Year of study" options={YEARS} value={study} onChange={v => { setStudy(v); setSemester('') }} />
      <FilterDropdown label="Semester" options={semesterOptions(study)} value={semester} onChange={setSemester} />
      <FilterDropdown label="Subject type" options={options(data.types)} value={type} onChange={setType} />
      <FilterDropdown label="Assignment" options={options(['Assigned','Unassigned'])} value={status} onChange={setStatus} />
      <SearchBar value={search} onChange={setSearch} placeholder="Search subject name or code" />
    </div>
    <DataTable key={[year,study,semester,type,status,search].join('/')} rows={offerings}
      emptyTitle={data.years.length ? 'No offerings match these filters' : 'An admin must configure an academic year before subjects can be offered'}
      columns={[
        ...subjectColumns, column('academicYear','Academic year'), column('studyYear','Year'), column('semester','Sem'),
        column('faculty','Assigned faculty', r => r.faculty ? r.employeeId + ' · ' + r.faculty : 'Unassigned'),
        column('status','Status', r => r.closed ? 'Closed' : r.yearId === active?.id && r.term === active.activeTerm ? 'Active' : 'Planned'),
      ]} actions={r => <div className="actions">
        {details(r)}
        {!readOnly && !r.closed && <>
          <button className="link-btn" onClick={() => open('faculty', r)}>{r.teacherId ? 'Replace faculty' : 'Assign faculty'}</button>
          {r.teacherId && <button className="link-btn" onClick={() => open('remove', r)}>Remove faculty</button>}
        </>}
      </div>} />
    <h2 className="section-title">Subject catalogue</h2>
    <p className="muted">Reusable across academic years. Search and subject type filters apply here.</p>
    <DataTable key={search + type} rows={subjects} emptyTitle="No matching department subjects"
      columns={[...subjectColumns, column('status','Status')]}
      actions={r => <div className="actions">
        {details(r)}
        {!readOnly && r.status === 'active' && <>
          <button className="btn btn-sm" onClick={() => open('edit',r)}>Edit</button>
          <button className="btn btn-sm" disabled={!data.years.length} onClick={() => offer(r.id)}>Offer</button>
          <button className="link-btn" onClick={() => open('archive',r)}>Archive</button>
        </>}
      </div>} />
    <h2 className="section-title">Faculty workload</h2>
    <p className="muted">Offerings per active faculty member for the selected academic year, year of study and semester.</p>
    <DataTable rows={workload} emptyTitle="No active department faculty"
      columns={[column('employeeId','Faculty ID'),column('name','Faculty'),column('designation','Designation'),column('count','Subjects')]} />
    {dialog && <SubjectDialogs dialog={dialog} close={() => setDialog(null)} data={data} save={save} />}
  </>
}

export default function SubjectManagement({ readOnly = false }) {
  const { db, loading } = useData()
  const { user } = useAuth()
  const [selection, setSelection] = useState('')
  const id = readOnly ? selection || db.departments[0]?.id : user.departmentId
  const department = db.departments.find(d => d.id === id)
  if (!department) return <EmptyState title={loading ? 'Loading departments…' : 'No department available'} />
  return <>
    {readOnly && <div className="toolbar">
      <select className="filter" aria-label="Department" value={id} onChange={e => setSelection(e.target.value)}>
        {db.departments.map(d => <option key={d.id} value={d.id}>{d.code} · {d.name}</option>)}
      </select>
    </div>}
    <AcademicData key={id} path={'subjects?departmentId=' + encodeURIComponent(id)}>
      {(data, save) => <DepartmentSubjects department={department} readOnly={readOnly} data={data} save={save} />}
    </AcademicData>
  </>
}
