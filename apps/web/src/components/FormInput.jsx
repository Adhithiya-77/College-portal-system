import { useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'

export default function FormInput({ label, name, type = 'text', value, onChange, options, emptyLabel = 'Select…', error, hint, wide, ...rest }) {
  const [show, setShow] = useState(false)
  const id = `f-${name}`
  const isPassword = type === 'password'
  const inputType = isPassword ? (show ? 'text' : 'password') : type
  const common = { id, name, value, 'aria-invalid': !!error, 'aria-describedby': error ? id + '-error' : undefined,
    onChange: (e) => onChange(name, e.target.value), ...rest }

  let control
  if (type === 'select') {
    control = (
      <select {...common}>
        <option value="">{emptyLabel}</option>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    )
  } else if (type === 'textarea') {
    control = <textarea rows={4} {...common} />
  } else if (isPassword) {
    control = (
      <div className="input-icon">
        <input type={inputType} autoComplete="new-password" {...common} />
        <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide password' : 'Show password'}>
          {show ? <EyeOff size={17} /> : <Eye size={17} />}
        </button>
      </div>
    )
  } else {
    control = <input type={type} {...common} />
  }

  return (
    <div className={`field ${wide || type === 'textarea' ? 'wide' : ''}`}>
      <label htmlFor={id}>{label}</label>
      {control}
      {error ? <small id={id + '-error'} className="error" role="alert">{error}</small> : hint && <small>{hint}</small>}
    </div>
  )
}
