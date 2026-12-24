import { useEffect, useState } from 'react'
import LoadingSpinner from '../LoadingSpinner'
import EmptyState from '../EmptyState'
import { useData } from '../../context/DataContext'
import { api } from '../../services/api'

export const termName = term => term === 1 ? 'First Term' : 'Second Term'
export const options = list => list.map(value => ({ value, label: value }))
export const yearOptions = years => years.map(y => ({ value: y.id, label: y.name }))
export const semesterOptions = year => (year ? [year * 2 - 1, year * 2] : [1,2,3,4,5,6,7,8])
  .map(n => ({ value: String(n), label: 'Semester ' + n }))
export const column = (key, label, render) => ({ key, label, render })
export const allocationColumns = [
  column('academicYear', 'Academic year'), column('department', 'Dept'),
  column('studyYear', 'Year'), column('semester', 'Semester'),
  column('className', 'Class', r => r.className || 'Unallocated'),
  column('section', 'Section'), column('status', 'Status'),
]
export const subjectColumns = [
  column('code', 'Code', r => <strong>{r.code}</strong>), column('name', 'Subject'),
  column('type', 'Type'), column('credits', 'Credits'),
]

export default function AcademicData({ path, children }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  const { run, reload } = useData()
  const refresh = () => setRevision(n => n + 1)

  useEffect(() => {
    const controller = new AbortController()
    setError('')
    api.get('/academics/' + path, { signal: controller.signal })
      .then(response => { if (!controller.signal.aborted) setData(response.data) })
      .catch(e => { if (!controller.signal.aborted) setError(e.message) })
    return () => controller.abort()
  }, [path, revision])

  async function save(method, resource, body, message, onError) {
    return run(async () => {
      await api.request({ method, url: '/academics/' + resource, data: body })
      refresh()
      if (resource === 'progression/confirm' || resource.endsWith('/activate')) await reload()
    }, message, onError)
  }

  if (error) return <div className="card pad">
    <EmptyState title="Unable to load academic data" hint={error} />
    <button className="btn" onClick={refresh}>Retry</button>
  </div>
  if (!data) return <LoadingSpinner label="Loading academic records…" />
  return children(data, save)
}
