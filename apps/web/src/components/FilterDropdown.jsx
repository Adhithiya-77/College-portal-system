export default function FilterDropdown({ label, value, onChange, options }) {
  return (
    <select className="filter" aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">{label}: All</option>
      {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  )
}
