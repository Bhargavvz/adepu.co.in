import { useState } from 'react'
import { attempt } from './data'
import { Field } from './Field'
import type { FieldDef } from './resources'

/** A short settings form. The server checks the values. */
export function Form({
  fields,
  start,
  onSave,
}: {
  fields: FieldDef[]
  start: Record<string, unknown>
  onSave: (values: Record<string, unknown>) => Promise<unknown>
}) {
  const [values, setValues] = useState(() => Object.fromEntries(fields.map((f) => [f.name, start[f.name]])))
  const [busy, setBusy] = useState(false)
  return (
    <form
      className="grid max-w-2xl gap-5"
      onSubmit={async (event) => {
        event.preventDefault()
        setBusy(true)
        await attempt(() => onSave(values), 'Saved.')
        setBusy(false)
      }}
    >
      {fields.map((field) => (
        <Field
          key={field.name}
          field={field}
          value={values[field.name]}
          onChange={(value) => setValues((old) => ({ ...old, [field.name]: value }))}
        />
      ))}
      <button type="submit" className="button justify-self-start" disabled={busy}>
        Save
      </button>
    </form>
  )
}
