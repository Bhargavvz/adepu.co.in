import { lazy, Suspense, useId, useState } from 'react'
import { imageUrl } from '@/shared/images'
import type { Photo, RichText as RichValue } from '@/shared/schemas'
import { useCollection } from './data'
import { PhotoPicker } from './PhotoPicker'
import type { FieldDef } from './resources'

const RichText = lazy(() => import('./RichText').then((m) => ({ default: m.RichText })))

interface Props {
  field: FieldDef
  value: unknown
  onChange: (value: unknown) => void
  error?: string | undefined
  disabled?: boolean | undefined
}

const Thumb = ({ photo }: { photo: Photo }) => (
  <img src={imageUrl(photo.path, photo.w, 480)} alt="" className="size-24 object-cover" />
)

function PhotoInput({ value, onChange }: { value: Photo | null; onChange: (value: Photo | null) => void }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="flex items-center gap-3">
      {value && <Thumb photo={value} />}
      <button type="button" className="button quiet" onClick={() => setOpen(true)}>
        {value ? 'Change' : 'Choose a photo'}
      </button>
      {value && (
        <button type="button" className="button quiet" onClick={() => onChange(null)}>
          Remove
        </button>
      )}
      {open && (
        <PhotoPicker
          onClose={() => setOpen(false)}
          onPick={(photo) => {
            onChange(photo)
            setOpen(false)
          }}
        />
      )}
    </div>
  )
}

function PhotosInput({ value, onChange }: { value: Photo[]; onChange: (value: Photo[]) => void }) {
  const [open, setOpen] = useState(false)
  return (
    <div>
      <ul className="flex flex-wrap gap-3">
        {value.map((photo, i) => (
          <li key={photo.path} className="grid gap-1">
            <Thumb photo={photo} />
            <button
              type="button"
              className="link text-sm"
              onClick={() => onChange(value.filter((_, n) => n !== i))}
            >
              Remove {i + 1}
            </button>
          </li>
        ))}
      </ul>
      <button type="button" className="button quiet mt-3" onClick={() => setOpen(true)}>
        Add a scan
      </button>
      {open && (
        <PhotoPicker
          onClose={() => setOpen(false)}
          onPick={(photo) => {
            if (!value.some((p) => p.path === photo.path)) onChange([...value, photo])
            setOpen(false)
          }}
        />
      )}
    </div>
  )
}

function useOptions(field: FieldDef): { value: string; label: string }[] {
  const members = useCollection('members').docs
  const branches = useCollection('branches').docs
  const albums = useCollection('albums').docs
  if (field.kind === 'member' || field.kind === 'members') {
    return [...members].sort((a, b) => a.order - b.order).map((m) => ({ value: m.id, label: m.fullName }))
  }
  if (field.kind === 'branch') return branches.map((b) => ({ value: b.id, label: b.name }))
  if (field.kind === 'album') return albums.map((a) => ({ value: a.id, label: a.title }))
  return (field.options ?? []).map((o) =>
    typeof o === 'string' ? { value: o, label: o.charAt(0).toUpperCase() + o.slice(1) } : o,
  )
}

/** datetime-local has no time zone, so it is read as the editor's own time. */
const toLocal = (iso: unknown) => {
  if (typeof iso !== 'string' || !iso) return ''
  const date = new Date(iso)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}

export function Field({ field, value, onChange, error, disabled }: Props) {
  const id = useId()
  const options = useOptions(field)
  const text = value === null || value === undefined ? '' : String(value)
  const empty = (next: string) => (next === '' && field.optional ? null : next)
  const common = {
    id,
    disabled,
    className: 'input',
    'aria-invalid': error ? true : undefined,
    'aria-describedby': error || field.hint ? `${id}-note` : undefined,
  }

  const control = () => {
    switch (field.kind) {
      case 'textarea':
        return <textarea {...common} rows={5} value={text} onChange={(e) => onChange(e.target.value)} />
      case 'lines':
        return (
          <textarea
            {...common}
            rows={5}
            value={(value as string[] | undefined)?.join('\n') ?? ''}
            onChange={(e) => onChange(e.target.value.split('\n'))}
            onBlur={() => onChange(((value as string[]) ?? []).map((line) => line.trim()).filter(Boolean))}
          />
        )
      case 'number':
        return (
          <input
            {...common}
            type="number"
            value={text}
            onChange={(e) =>
              onChange(e.target.value === '' ? (field.optional ? null : undefined) : Number(e.target.value))
            }
          />
        )
      case 'toggle':
        return (
          <input
            id={id}
            type="checkbox"
            className="size-6 accent-walnut"
            checked={Boolean(value)}
            disabled={disabled}
            onChange={(e) => onChange(e.target.checked)}
          />
        )
      case 'select':
      case 'member':
      case 'branch':
      case 'album':
        return (
          <select
            {...common}
            value={text}
            onChange={(e) => onChange(field.numeric ? Number(e.target.value) : empty(e.target.value))}
          >
            {(field.optional || !text) && <option value="">{field.optional ? 'None' : 'Choose'}</option>}
            {options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        )
      case 'members': {
        const chosen = (value as string[] | undefined) ?? []
        return (
          <div className="flex max-h-56 flex-wrap gap-2 overflow-auto border border-edge p-2" id={id}>
            {options.map((o) => (
              <label key={o.value} className="chip">
                <input
                  type="checkbox"
                  checked={chosen.includes(o.value)}
                  onChange={(e) =>
                    onChange(e.target.checked ? [...chosen, o.value] : chosen.filter((x) => x !== o.value))
                  }
                />
                {o.label}
              </label>
            ))}
          </div>
        )
      }
      case 'photo':
        return <PhotoInput value={(value as Photo | null) ?? null} onChange={onChange} />
      case 'photos':
        return <PhotosInput value={(value as Photo[] | undefined) ?? []} onChange={onChange} />
      case 'rich':
        return (
          <Suspense fallback={<p>Loading the editor…</p>}>
            <RichText label={field.label} value={(value as RichValue) ?? null} onChange={onChange} />
          </Suspense>
        )
      case 'date':
        return (
          <input {...common} type="date" value={text} onChange={(e) => onChange(empty(e.target.value))} />
        )
      case 'datetime':
        return (
          <input
            {...common}
            type="datetime-local"
            value={toLocal(value)}
            onChange={(e) => onChange(e.target.value ? new Date(e.target.value).toISOString() : null)}
          />
        )
      case 'color':
        return <input {...common} type="color" value={text} onChange={(e) => onChange(e.target.value)} />
      default:
        return (
          <input
            {...common}
            lang={field.kind === 'telugu' ? 'te' : undefined}
            placeholder={field.kind === 'familyDate' ? '1975-05-15 or --05-15' : undefined}
            value={text}
            onChange={(e) => onChange(empty(e.target.value))}
          />
        )
    }
  }

  return (
    <div className="field">
      <label htmlFor={id}>{field.label}</label>
      {control()}
      {(error || field.hint) && (
        <p id={`${id}-note`} className={error ? 'error' : 'label'}>
          {error ?? field.hint}
        </p>
      )}
    </div>
  )
}
