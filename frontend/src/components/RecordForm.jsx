import { useState } from 'react'
import FormInput from './FormInput'

const patterns = {
  email: [/^\S+@\S+\.\S+$/, 'Enter a valid email address.'],
  tel: [/^[6-9]\d{9}$/, 'Enter a 10-digit mobile number.'],
}

// fields: [{ name, label, type, options, required (default true), show(values), validate(value, values) }]
export default function RecordForm({ fields, initial, onSubmit, onCancel, submitLabel = 'Save' }) {
  const [values, setValues] = useState(() => Object.fromEntries(fields.map((f) => [f.name, initial?.[f.name] ?? ''])))
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const shown = fields.filter((f) => !f.show || f.show(values))

  const change = (name, value) => {
    setValues((v) => ({ ...v, [name]: value }))
    setErrors((e) => ({ ...e, [name]: undefined }))
  }

  const submit = async (e) => {
    e.preventDefault()
    const found = {}
    const clean = {}
    for (const f of fields) {
      const visible = shown.includes(f)
      const value = visible ? String(values[f.name]).trim() : ''
      clean[f.name] = value
      if (!visible) continue
      if (!value && f.required !== false) found[f.name] = `${f.label} is required.`
      else if (value && patterns[f.type] && !patterns[f.type][0].test(value)) found[f.name] = patterns[f.type][1]
      else if (value && f.validate) found[f.name] = f.validate(value, values) || undefined
      if (!found[f.name]) delete found[f.name]
    }
    setErrors(found)
    if (Object.keys(found).length) return
    setBusy(true)
    try {
      await onSubmit(clean)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="form-grid" onSubmit={submit} noValidate>
      {shown.map((f) => (
        <FormInput key={f.name} name={f.name} label={f.label} type={f.type} options={f.options} emptyLabel={f.emptyLabel} wide={f.wide} hint={f.hint}
          disabled={f.disabled} value={values[f.name]} error={errors[f.name]} onChange={change} />
      ))}
      <div className="form-actions wide">
        <button type="button" className="btn" onClick={onCancel}>Cancel</button>
        <button className="btn btn-gold" disabled={busy}>{busy ? 'Saving…' : submitLabel}</button>
      </div>
    </form>
  )
}
