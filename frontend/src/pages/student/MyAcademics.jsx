import AcademicData, { allocationColumns, column, subjectColumns, termName } from '../../components/academics/AcademicData'
import PageHeader from '../../components/PageHeader'
import DataTable from '../../components/DataTable'
import Panel from '../../components/Panel'
import EmptyState from '../../components/EmptyState'

export default function MyAcademics() {
  return <AcademicData path="me">{({ current, subjects, history }) => <>
    <PageHeader title="My Academics" subtitle={current && [current.registerNo, current.department, current.academicYear].join(' · ')} />
    {current ? <Panel title={current.status === 'graduated' ? 'Graduated' : termName(current.term)}>
      <h3>Year {current.studyYear} · Semester {current.semester}</h3>
      <p>{current.className || 'Class pending'} · Section {current.section}</p>
    </Panel> : <EmptyState title="No academic allocation yet" hint="Your current semester will appear after term activation." />}
    <h2 className="section-title">My Subjects</h2>
    <DataTable rows={subjects} emptyTitle={current?.status === 'graduated' ? 'Your programme is complete' : 'No subjects assigned for this semester yet'}
      columns={[...subjectColumns, column('faculty', 'Faculty', r => r.faculty || 'Unassigned')]} />
    <h2 className="section-title">Academic History</h2>
    <DataTable rows={history} columns={allocationColumns} emptyTitle="No previous academic records" />
  </>}</AcademicData>
}
