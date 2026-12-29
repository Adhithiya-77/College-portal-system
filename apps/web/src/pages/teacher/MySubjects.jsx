import { useState } from 'react'
import AcademicData, { column, subjectColumns, termName } from '../../components/academics/AcademicData'
import PageHeader from '../../components/PageHeader'
import DataTable from '../../components/DataTable'
import Modal from '../../components/Modal'
import { useAuth } from '../../features/auth/AuthContext'
import { useData } from '../../context/DataContext'
import { deptCode } from '../../services/access'

export default function MySubjects() {
  const { user } = useAuth()
  const { db } = useData()
  const [selected, setSelected] = useState(null)
  return <AcademicData path="my-subjects">{({ current, offerings }) => <>
    <PageHeader title="My Subjects" subtitle={[deptCode(db, user.departmentId),
      current ? current.name + ' · ' + termName(current.activeTerm) : 'No active academic year'].join(' · ')} />
    <DataTable rows={offerings} emptyTitle="No subjects assigned to you for the current academic year"
      columns={[
        ...subjectColumns.slice(0, 2), column('academicYear', 'Academic year'),
        column('studyYear', 'Year'), column('semester', 'Semester'),
        column('classes', 'Class sections', r => r.classes.map(c => c.name + ' (' + c.section + ')').join(', ') || 'No classes set'),
        column('students', 'Students', r => r.students.length),
      ]}
      actions={r => <button className="btn btn-sm" onClick={() => setSelected(r)}>View students</button>} />
    {selected && <Modal title={selected.code + ' · ' + selected.name} onClose={() => setSelected(null)}>
      <p>{selected.academicYear} · Year {selected.studyYear} · Semester {selected.semester}</p>
      <DataTable rows={selected.students} emptyTitle="No students allocated to this semester yet"
        columns={[column('registerNo', 'Register No.'), column('name', 'Student'),
          column('className', 'Class', r => r.className || 'Pending'), column('section', 'Section')]} />
    </Modal>}
  </>}</AcademicData>
}
