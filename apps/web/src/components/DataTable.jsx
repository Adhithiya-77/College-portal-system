import { useState } from 'react'
import Pagination from './Pagination'
import EmptyState from './EmptyState'
import { PAGE_SIZE } from '../data/constants'

// columns: [{ key, label, render? }]. Rows stack into cards on small screens.
export default function DataTable({ columns, rows, actions, pageSize = PAGE_SIZE, emptyTitle = 'No records found' }) {
  const [page, setPage] = useState(1)
  const safePage = Math.min(page, Math.max(1, Math.ceil(rows.length / pageSize)))
  const visible = rows.slice((safePage - 1) * pageSize, safePage * pageSize)

  if (!rows.length) return <div className="card"><EmptyState title={emptyTitle} /></div>

  return (
    <div className="card table-card">
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              {columns.map((c) => <th key={c.key}>{c.label}</th>)}
              {actions && <th className="right">Actions</th>}
            </tr>
          </thead>
          <tbody>
            {visible.map((row) => (
              <tr key={row.id}>
                {columns.map((c) => <td key={c.key} data-label={c.label}><div>{c.render ? c.render(row) : row[c.key]}</div></td>)}
                {actions && <td data-label="Actions" className="right"><div className="row-actions">{actions(row)}</div></td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pagination page={safePage} pageSize={pageSize} total={rows.length} onChange={setPage} />
    </div>
  )
}
