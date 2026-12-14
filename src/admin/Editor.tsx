import { zodResolver } from '@hookform/resolvers/zod'
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { type Collection, schemas } from '@/shared/schemas'
import { complain, save } from './data'
import { Field } from './Field'
import { confirm, toast } from './feedback'
import type { FieldDef } from './resources'

type Values = Record<string, unknown>

const slugify = (text: string) =>
  text
    .toLowerCase()
    .replace(/\bdr\.?\s/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')

const asSelect = (field: FieldDef, options: unknown): FieldDef => ({
  ...field,
  kind: 'select',
  numeric: true,
  options: ((options as string[] | undefined) ?? []).map((label, i) => ({ value: String(i), label })),
})

interface Props {
  collection: Collection
  title: string
  fields: FieldDef[]
  /** Undefined for a new entry. */
  doc: (Values & { id: string }) | undefined
  defaults: Values
  autosaveWhen?: ((values: Values) => boolean) | undefined
  locked?: string | undefined
  onClose: () => void
  children?: ((tools: { set: (name: string, value: unknown) => void }) => ReactNode) | undefined
}

export function Editor({
  collection,
  title,
  fields,
  doc,
  defaults,
  autosaveWhen,
  locked,
  onClose,
  children,
}: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const id = useRef(doc?.id)
  const [saving, setSaving] = useState(false)
  const [savedAt, setSavedAt] = useState<string | null>(null)
  const { control, handleSubmit, watch, setValue, getValues, reset, formState } = useForm<Values>({
    defaultValues: doc ?? defaults,
    resolver: zodResolver(schemas[collection] as never) as never,
  })
  const { isDirty, errors } = formState

  useEffect(() => dialog.current?.showModal(), [])

  const store = useCallback(async () => {
    const values = getValues()
    setSaving(true)
    try {
      id.current = await save(
        collection,
        id.current,
        Object.fromEntries(fields.map((f) => [f.name, values[f.name]])),
      )
      // Anything typed while the request was running stays unsaved.
      reset(values, { keepValues: true })
      setSavedAt(new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }))
      return true
    } catch (error) {
      complain(error)
      return false
    } finally {
      setSaving(false)
    }
  }, [collection, fields, getValues, reset])

  const submit = handleSubmit(
    async () => {
      if (await store()) {
        toast('Saved.')
        onClose()
      }
    },
    () => toast('Some fields need another look.', { bad: true }),
  )

  // Drafts save themselves four seconds after the last change. Live pages wait for the Save button.
  useEffect(() => {
    if (!autosaveWhen) return
    let timer: ReturnType<typeof setTimeout>
    const { unsubscribe } = watch((values, { name }) => {
      // A reset after saving has no name. Only real edits count.
      if (!name) return
      clearTimeout(timer)
      if (autosaveWhen(values as Values)) timer = setTimeout(() => handleSubmit(store)(), 4000)
    })
    return () => {
      clearTimeout(timer)
      unsubscribe()
    }
  }, [autosaveWhen, watch, handleSubmit, store])

  // New entries get their web address from the title until someone types their own.
  useEffect(() => {
    const slug = fields.find((f) => f.slugOf)
    if (doc || !slug?.slugOf) return
    const { unsubscribe } = watch((values, { name }) => {
      if (name === slug.slugOf) setValue(slug.name, slugify(String(values[slug.slugOf as string] ?? '')))
    })
    return unsubscribe
  }, [doc, fields, watch, setValue])

  const leave = async () => {
    if (!isDirty || (await confirm('Leave without saving?', 'Your changes will be lost.', 'Leave'))) onClose()
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby="editor-title"
      onCancel={(event) => {
        event.preventDefault()
        leave()
      }}
      onKeyDown={(event) => {
        if ((event.ctrlKey || event.metaKey) && event.key === 's') {
          event.preventDefault()
          if (!locked) submit()
        }
      }}
      className="my-0 mr-0 ml-auto h-dvh max-h-none w-[min(46rem,100vw)] max-w-none border-l border-muted bg-paper text-ink backdrop:bg-ink/40"
    >
      <form onSubmit={submit} noValidate className="grid min-h-full grid-rows-[auto_1fr_auto]">
        <header className="sticky top-0 z-10 flex items-center gap-3 border-b border-edge bg-paper px-5 py-3">
          <h2 id="editor-title" className="mr-auto text-2xl">
            {title}
          </h2>
          <span className="label" role="status">
            {saving ? 'Saving' : savedAt ? `Saved ${savedAt}` : ''}
          </span>
          <button type="button" className="button quiet" onClick={leave}>
            Close
          </button>
        </header>
        <div className="grid content-start gap-5 p-5">
          {locked && <p className="border-l-4 border-kumkum pl-3">{locked}</p>}
          {fields.map((field) => (
            <Controller
              key={field.name}
              name={field.name}
              control={control}
              render={({ field: input }) => {
                const error = errors[field.name]
                const message =
                  error?.message ?? (error as { root?: { message?: string } } | undefined)?.root?.message
                return (
                  <Field
                    field={field.kind === 'choice' ? asSelect(field, watch('options')) : field}
                    value={input.value}
                    onChange={input.onChange}
                    disabled={
                      Boolean(locked) || (collection === 'invites' && field.name === 'email' && Boolean(doc))
                    }
                    error={message ? String(message) : undefined}
                  />
                )
              }}
            />
          ))}
          {children?.({ set: (name, value) => setValue(name, value, { shouldDirty: true }) })}
        </div>
        {!locked && (
          <footer className="sticky bottom-0 flex justify-end gap-3 border-t border-edge bg-paper px-5 py-3">
            <button type="submit" className="button" disabled={saving}>
              Save
            </button>
          </footer>
        )}
      </form>
    </dialog>
  )
}
