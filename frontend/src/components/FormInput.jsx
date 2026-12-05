export default function FormInput({ label, name, type = 'text', value, onChange, options, error, hint, wide, ...rest }) {
  const id = `f-${name}`
  const common = { id, name, value, 'aria-invalid': !!error, onChange: (e) => onChange(name, e.target.value), ...rest }
  let control
  if (type === 'select') {
    control = (
      <select {...common}>
        <option value="">Select…</option>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    )
  } else if (type === 'textarea') control = <textarea rows={4} {...common} />
  else control = <input type={type} {...common} />

  return (
    <div className={`field ${wide || type === 'textarea' ? 'wide' : ''}`}>
      <label htmlFor={id}>{label}</label>
      {control}
      {error ? <small className="error">{error}</small> : hint && <small>{hint}</small>}
    </div>
  )
}
