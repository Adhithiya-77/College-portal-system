import { useState } from 'react'
import Modal from '../../components/Modal'
import ConfirmationDialog from '../../components/ConfirmationDialog'
import FormInput from '../../components/FormInput'
import RecordForm from '../../components/RecordForm'
import DataTable from '../../components/DataTable'
import { column, options, semesterOptions, yearOptions } from '../../components/academics/AcademicData'
import { YEARS } from '../../data/constants'

function FacultyPicker({ faculty, value, onChange, required }) {
  const [search, setSearch] = useState('')
  const choices = faculty.map(f => ({
    value: f.id, label: [f.employeeId, f.name, f.department, f.designation].filter(Boolean).join(' · '),
  })).filter(f => f.label.toLowerCase().includes(search.trim().toLowerCase()))
  return <>
    <FormInput wide label="Search faculty" name="facultySearch" type="search" value={search}
      placeholder="ID, name, department or designation" onChange={(_, query) => { setSearch(query); onChange('') }} />
    <FormInput wide type="select" name="teacherId" label="Assigned faculty" value={value} options={choices}
      required={required} emptyLabel={required ? 'Select faculty' : 'Unassigned'}
      hint={!choices.length ? 'No matching active faculty in this department.' : 'Applies to every section in this year of study.'}
      onChange={(_, id) => onChange(id)} />
  </>
}

function OfferingForm({ data, initial, submit, close }) {
  const [form, setForm] = useState(initial)
  const [busy, setBusy] = useState(false)
  const change = (name, value) => setForm({
    ...form, [name]: value, ...(['studyYear','yearId'].includes(name) && { semester: '' }),
  })
  const active = data.years.find(y => y.activeTerm)
  const choices = data.years.filter(y => !active || y.startDate >= active.startDate)
  const semesters = semesterOptions(form.studyYear).filter(o => active?.id !== form.yearId || active.activeTerm === 1 || Number(o.value) % 2 === 0)
  const subjects = data.subjects.filter(s => s.status === 'active').map(s => ({ value: s.id, label: s.code + ' · ' + s.name }))
  const field = (name, label, items, disabled = false) => <FormInput name={name} label={label} value={form[name]}
    type="select" options={items} onChange={change} required disabled={disabled} wide={name === 'subjectId'} />
  return <Modal title="Offer subject" onClose={close}>
    <form className="form-grid" onSubmit={async e => {
      e.preventDefault()
      setBusy(true)
      await submit('post', 'offerings', { ...form, studyYear: Number(form.studyYear), semester: Number(form.semester),
        teacherId: form.teacherId || null }, 'Subject offered')
      setBusy(false)
    }}>
      {field('yearId','Academic year',yearOptions(choices))}
      {field('studyYear','Year of study',YEARS)}
      {field('semester','Semester',form.studyYear ? semesters : [],!form.studyYear)}
      {field('subjectId','Subject',subjects)}
      <FacultyPicker faculty={data.faculty} value={form.teacherId} onChange={id => change('teacherId', id)} />
      <div className="form-actions wide">
        <button type="button" className="btn" onClick={close}>Cancel</button>
        <button className="btn btn-gold" disabled={busy || !form.studyYear || !semesters.some(o => o.value === form.semester)}>Offer subject</button>
      </div>
    </form>
  </Modal>
}

export default function SubjectDialogs({ dialog, close, data, save }) {
  const [teacher, setTeacher] = useState('')
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const { kind, row } = dialog
  const submit = async (...args) => {
    if (await save(...args)) close()
  }
  if (kind === 'offer') return <OfferingForm data={data} initial={row} submit={submit} close={close} />
  if (kind === 'edit') return <Modal title={row.id ? 'Edit subject' : 'Add subject'} onClose={close}>
    <RecordForm initial={row} onCancel={close} fields={[
      { name:'code', label:'Subject code' }, { name:'name', label:'Subject name' },
      { name:'credits', label:'Credits', type:'number', validate:v => (!Number.isFinite(Number(v)) || Number(v) < 0) && 'Enter a non-negative number.' },
      { name:'type', label:'Subject type', type:'select', options:options(data.types) },
    ]} onSubmit={values => submit(row.id ? 'put' : 'post', row.id ? 'subjects/' + row.id : 'subjects',
      { ...values, credits:Number(values.credits) }, 'Subject saved')} />
  </Modal>
  if (kind === 'archive') return <ConfirmationDialog title={'Archive ' + row.code + '?'}
    message="This prevents new offerings. Existing offerings and assignment history will remain available."
    confirmLabel="Archive subject" onClose={close}
    onConfirm={() => submit('post','subjects/' + row.id + '/archive', {}, 'Subject archived')} />

  if (kind === 'details') {
    const offeringIds = new Map(data.offerings.filter(o => o.subjectId === (row.subjectId || row.id)).map(o => [o.id, o]))
    return <Modal title={row.code + ' · ' + row.name} onClose={close}>
      <p>Subject ID · {row.subjectId || row.id}</p>
      <p>{row.type} · {row.credits} credits</p>
      <h3 className="section-title">Faculty assignment history</h3>
      <DataTable rows={data.history.filter(h => offeringIds.has(h.offeringId))} emptyTitle="No faculty history for this subject"
        columns={[
          column('offeringId', 'Offering', h => {
            const o = offeringIds.get(h.offeringId)
            return o.academicYear + ' · Sem ' + o.semester
          }),
          column('name', 'Faculty', h => h.employeeId + ' · ' + h.name),
          column('assignedAt','Assigned', h => new Date(h.assignedAt).toLocaleString()),
          column('endedAt','Ended', h => h.endedAt ? new Date(h.endedAt).toLocaleString() : '—'),
        ]} />
    </Modal>
  }

  const remove = kind === 'remove'
  const title = remove ? 'Remove faculty' : row.teacherId ? 'Replace faculty' : 'Assign faculty'
  const selected = data.faculty.find(f => f.id === teacher)
  const commit = async () => {
    setBusy(true)
    await submit('put','offerings/' + row.id + '/faculty',
      { teacherId:teacher || null, previousAssignmentId:row.assignmentId, confirmed:Boolean(row.teacherId) }, 'Faculty assignment updated')
    setBusy(false)
  }
  if (confirming || remove) return <ConfirmationDialog title={title + ' · ' + row.code}
    message={`${remove ? 'Remove ' + row.faculty : 'Replace ' + row.faculty + ' with ' + selected.name} for all sections of Semester ${row.semester}, ${row.academicYear}?`}
    confirmLabel={title} onConfirm={commit} onClose={close} />

  return <Modal title={title + ' · ' + row.code} onClose={close}>
    <p>{row.academicYear} · Semester {row.semester} · Current faculty · {row.faculty || 'Unassigned'}</p>
    <div className="form-grid">
      <FacultyPicker required faculty={data.faculty.filter(f => f.id !== row.teacherId)} value={teacher} onChange={setTeacher} />
      <div className="form-actions wide">
        <button className="btn" onClick={close}>Cancel</button>
        <button className="btn btn-gold" disabled={!teacher || busy}
          onClick={() => row.teacherId ? setConfirming(true) : commit()}>{title}</button>
      </div>
    </div>
  </Modal>
}
