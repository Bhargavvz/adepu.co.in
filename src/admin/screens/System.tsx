import { actions } from 'astro:actions'
import { useEffect, useState } from 'react'
import type { AuditEntry } from '@/shared/audit'
import { COLLECTIONS, type Collection } from '@/shared/schemas'
import { attempt, reload, run, useLoad } from '../data'
import { Form } from '../Form'
import { confirm } from '../feedback'
import type { FieldDef } from '../resources'
import { Heading, Status, sentence, when } from '../ui'

const shown = (value: unknown) =>
  value === undefined || value === null || value === ''
    ? 'empty'
    : typeof value === 'string'
      ? value
      : JSON.stringify(value)

export function Audit() {
  const [collection, setCollection] = useState<Collection | null>(null)
  const [entries, setEntries] = useState<AuditEntry[] | null>(null)
  const [error, setError] = useState<Error | null>(null)
  const [more, setMore] = useState(true)

  const load = async (from: AuditEntry[]) => {
    try {
      const next = await run(actions.admin.audit({ collection, before: from.at(-1)?.at ?? null }))
      setEntries([...from, ...next])
      setMore(next.length === 50)
      setError(null)
    } catch (problem) {
      setError(problem as Error)
    }
  }
  // biome-ignore lint/correctness/useExhaustiveDependencies: starts over only when the filter changes
  useEffect(() => {
    setEntries(null)
    load([])
  }, [collection])

  return (
    <>
      <Heading title="Audit log">
        <select
          className="input w-auto"
          aria-label="Show changes in"
          data-filter
          value={collection ?? ''}
          onChange={(event) => setCollection((event.target.value || null) as Collection | null)}
        >
          <option value="">Everything</option>
          {COLLECTIONS.map((name) => (
            <option key={name} value={name}>
              {sentence(name)}
            </option>
          ))}
        </select>
      </Heading>
      <Status
        ready={entries !== null}
        error={error}
        retry={() => load([])}
        empty={entries?.length === 0 && 'No changes recorded here yet.'}
      >
        <ul className="divide-y divide-edge border-y border-edge">
          {entries?.map((entry) => (
            <li key={entry.id}>
              <details className="py-3">
                <summary>
                  <strong>{entry.title}</strong> {entry.change} in {entry.collection}
                  <span className="label block">
                    {when(entry.at)} by {entry.by}
                  </span>
                </summary>
                {/* biome-ignore lint/a11y/noNoninteractiveTabindex: a scrolling region must be reachable by keyboard */}
                <section className="mt-3 relative overflow-x-auto" aria-label="Before and after" tabIndex={0}>
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Field</th>
                        <th>Before</th>
                        <th>After</th>
                      </tr>
                    </thead>
                    <tbody>
                      {[
                        ...new Set([...Object.keys(entry.before ?? {}), ...Object.keys(entry.after ?? {})]),
                      ].map((field) => (
                        <tr key={field}>
                          <td>{field}</td>
                          <td className="max-w-md break-words">{shown(entry.before?.[field])}</td>
                          <td className="max-w-md break-words">{shown(entry.after?.[field])}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </section>
              </details>
            </li>
          ))}
        </ul>
        {more && (
          <button type="button" className="button quiet mt-4" onClick={() => load(entries ?? [])}>
            Show older
          </button>
        )}
      </Status>
    </>
  )
}

export function Trash() {
  const { data, error, again } = useLoad(() => run(actions.admin.trash({})))
  const daysLeft = (deletedAt: string) =>
    Math.max(0, 30 - Math.floor((Date.now() - Date.parse(deletedAt)) / 86_400_000))
  return (
    <>
      <Heading title="Trash" />
      <p className="mb-6">
        Deleted things stay here for 30 days. After that they and their files are gone for good.
      </p>
      <Status
        ready={data !== null}
        error={error}
        retry={again}
        empty={data?.length === 0 && 'The trash is empty.'}
      >
        <ul className="divide-y divide-edge border-y border-edge">
          {data?.map((entry) => (
            <li key={entry.id} className="flex flex-wrap items-center justify-between gap-3 py-2">
              <span>
                {entry.title}
                <span className="label block">
                  {entry.collection}, {daysLeft(entry.deletedAt)} days left
                </span>
              </span>
              <button
                type="button"
                className="button quiet"
                aria-label={`Restore ${entry.title}`}
                onClick={() =>
                  attempt(async () => {
                    await run(actions.admin.restore({ collection: entry.collection, ids: [entry.docId] }))
                    await Promise.all([again(), reload(entry.collection)])
                  }, 'Restored.')
                }
              >
                Restore
              </button>
            </li>
          ))}
        </ul>
      </Status>
    </>
  )
}

export function Backups() {
  const { data, error, again } = useLoad(() => run(actions.admin.backups({})))
  const [collection, setCollection] = useState<Collection>('members')
  const start = async (kind: 'backup' | 'restore', path = '') => {
    if (
      kind === 'restore' &&
      !(await confirm(
        'Restore this backup?',
        `Every entry that was in the backup of ${path} goes back to how it was then. Entries added since stay. Make a fresh backup first.`,
        'Restore',
      ))
    ) {
      return
    }
    await attempt(() => run(actions.admin.startBackupJob({ kind, path })), 'Started. It takes a few minutes.')
    again()
  }
  return (
    <>
      <Heading title="Backups and export">
        <button type="button" className="button quiet" onClick={again}>
          Refresh
        </button>
        <button type="button" className="button" onClick={() => start('backup')}>
          Back up now
        </button>
      </Heading>
      <section className="mb-10">
        <h2 className="mb-2 text-2xl">Download a copy</h2>
        <p className="mb-4 max-w-prose">
          The files hold the family’s private information. Keep them somewhere safe. Sealed time capsules are
          left out.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <a className="button" href="/api/admin/export" download>
            Everything, JSON
          </a>
          <select
            className="input w-auto"
            aria-label="What to export as a spreadsheet"
            value={collection}
            onChange={(event) => setCollection(event.target.value as Collection)}
          >
            {COLLECTIONS.map((name) => (
              <option key={name} value={name}>
                {sentence(name)}
              </option>
            ))}
          </select>
          <a className="button quiet" href={`/api/admin/export?collection=${collection}`} download>
            That one, CSV
          </a>
        </div>
      </section>
      <section>
        <h2 className="mb-2 text-2xl">Backups</h2>
        <p className="mb-4">One is made every night at 2:30 and kept for 30 days.</p>
        <Status
          ready={data !== null}
          error={error}
          retry={again}
          empty={data?.length === 0 && 'No backups yet.'}
        >
          <ul className="divide-y divide-edge border-y border-edge">
            {data?.map((job) => (
              <li key={job.id} className="flex flex-wrap items-center justify-between gap-3 py-2">
                <span>
                  {sentence(job.kind)} {job.status}
                  {job.error && <span className="error">: {job.error}</span>}
                  <span className="label block">{when(job.createdAt)}</span>
                </span>
                {job.kind === 'backup' && job.status === 'done' && (
                  <button type="button" className="button quiet" onClick={() => start('restore', job.path)}>
                    Restore this
                  </button>
                )}
              </li>
            ))}
          </ul>
        </Status>
      </section>
    </>
  )
}

const SITE_FIELDS: FieldDef[] = [
  { name: 'title', label: 'Name of the site', kind: 'text', hint: 'Used on the share card.' },
  {
    name: 'description',
    label: 'One line about the family',
    kind: 'textarea',
    hint: 'Used on the share card.',
  },
  {
    name: 'shareImage',
    label: 'Photo for links shared on WhatsApp and elsewhere',
    kind: 'photo',
    hint: 'Only a photo marked as public is used. Leave empty for the drawn card.',
  },
  {
    name: 'maintenance',
    label: 'Close the family pages for now',
    kind: 'toggle',
    hint: 'Admins can still get in.',
  },
]

export function Settings() {
  const { data, error, again } = useLoad(() => run(actions.admin.settings({})))
  return (
    <>
      <Heading title="Settings" />
      <Status ready={data !== null} error={error} retry={again}>
        {data && (
          <>
            <Form
              fields={SITE_FIELDS}
              start={data.site}
              onSave={(values) => run(actions.admin.saveSite(values))}
            />
            <section className="mt-12">
              <h2 className="mb-3 text-2xl">Requests to take something down</h2>
              {data.removalRequests.length === 0 ? (
                <p>No open requests.</p>
              ) : (
                <ul className="divide-y divide-edge border-y border-edge">
                  {data.removalRequests.map((request) => (
                    <li key={request.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                      <span className="max-w-prose">
                        {request.what}
                        <span className="label block">
                          {request.email}, {when(request.createdAt)}
                        </span>
                      </span>
                      <button
                        type="button"
                        className="button quiet"
                        onClick={() =>
                          attempt(async () => {
                            await run(actions.admin.closeRemoval({ id: request.id }))
                            await again()
                          }, 'Marked as done.')
                        }
                      >
                        Done
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
      </Status>
    </>
  )
}
