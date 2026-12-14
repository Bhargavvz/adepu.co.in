import { actions } from 'astro:actions'
import { useState } from 'react'
import { richTextToPlain } from '@/lib/rich-text'
import { FESTIVALS, type RichText } from '@/shared/schemas'
import { attempt, reload, run, useCollection, useLoad } from '../data'
import { Form } from '../Form'
import { confirm } from '../feedback'
import { List } from '../List'
import { type FieldDef, RESOURCES } from '../resources'
import { Heading, Status, sentence, when } from '../ui'

function Versions({ storyId, set }: { storyId: string; set: (name: string, value: unknown) => void }) {
  const { data, error, again } = useLoad(() => run(actions.admin.versions({ storyId })))
  return (
    <Status
      ready={data !== null}
      error={error}
      retry={again}
      empty={
        data?.length === 0 && 'No older versions yet. One is kept every few minutes while the text changes.'
      }
    >
      <ul className="divide-y divide-edge">
        {data?.map((version) => (
          <li key={version.id} className="flex flex-wrap items-center gap-3 py-2">
            <div className="min-w-0 grow">
              <span className="label">{when(version.savedAt)}</span>
              <p className="truncate">{richTextToPlain(version.body as RichText).slice(0, 140) || 'Empty'}</p>
            </div>
            <button
              type="button"
              className="button quiet"
              onClick={async () => {
                if (
                  await confirm(
                    'Bring back this version?',
                    'It replaces the text in the form. Nothing is lost until you save.',
                    'Bring back',
                  )
                ) {
                  set('title', version.title)
                  set('body', version.body)
                }
              }}
            >
              Bring back
            </button>
          </li>
        ))}
      </ul>
    </Status>
  )
}

export const Stories = () => (
  <List
    resource={RESOURCES.stories}
    panel={(doc, { set }) =>
      doc && (
        <details className="border-t border-edge pt-4">
          <summary className="font-medium">Older versions</summary>
          <div className="mt-3">
            <Versions storyId={doc.id} set={set} />
          </div>
        </details>
      )
    }
  />
)

function Seal({ id, year }: { id: string; year: number }) {
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const seal = async () => {
    if (
      !(await confirm(
        `Seal it until ${year}?`,
        'The site will not show it to anyone before then, whatever their role, and it cannot be changed.',
        'Seal it',
      ))
    )
      return
    setBusy(true)
    const ok = await attempt(() => run(actions.admin.sealCapsule({ id, message })), `Sealed until ${year}.`)
    if (ok) await reload('timeCapsules')
    setBusy(false)
  }
  return (
    <section className="field border-t border-edge pt-4">
      <label htmlFor="capsule-message">What goes inside</label>
      <textarea
        id="capsule-message"
        className="input"
        rows={8}
        maxLength={20_000}
        value={message}
        onChange={(event) => setMessage(event.target.value)}
      />
      <button
        type="button"
        className="button justify-self-start"
        disabled={busy || !message.trim()}
        onClick={seal}
      >
        Seal it
      </button>
    </section>
  )
}

export const Capsules = () => (
  <List
    resource={RESOURCES.timeCapsules}
    locked={(doc) =>
      doc.state === 'sealed'
        ? `Sealed. It opens by itself on 1 January ${doc.unlockYear}.`
        : doc.state === 'open'
          ? 'This capsule has been opened.'
          : undefined
    }
    panel={(doc) =>
      doc?.state === 'empty' ? (
        <Seal id={doc.id} year={Number(doc.unlockYear)} />
      ) : (
        !doc && <p>Save it first, then write what goes inside.</p>
      )
    }
  />
)

/** One measure per poll, so one colour. The count stands beside each bar, and the bars are a plain list to a screen reader. */
function Results() {
  const { docs: polls } = useCollection('polls')
  const { data, error, again } = useLoad(() => run(actions.admin.pollResults({})))
  const asked = polls.filter((poll) => poll.state !== 'draft')
  return (
    <section className="mt-12">
      <h2 className="mb-4 text-2xl">Results</h2>
      <Status
        ready={data !== null}
        error={error}
        retry={again}
        empty={asked.length === 0 && 'Open a poll to see its votes here.'}
      >
        <div className="grid gap-10 xl:grid-cols-2">
          {asked.map((poll) => {
            const counts = poll.options.map((_, i) => data?.[poll.id]?.[i] ?? 0)
            const total = counts.reduce((sum, count) => sum + count, 0)
            const most = Math.max(1, ...counts)
            return (
              <figure key={poll.id}>
                <figcaption className="mb-3 font-medium">
                  {poll.question} <span className="label">{total === 1 ? '1 vote' : `${total} votes`}</span>
                </figcaption>
                <ul className="grid gap-3">
                  {poll.options.map((option, i) => {
                    const count = counts[i] ?? 0
                    const share = total ? Math.round((count / total) * 100) : 0
                    return (
                      <li key={option} title={`${option}: ${count} of ${total}, ${share}%`}>
                        <span className="flex justify-between gap-4">
                          <span>{option}</span>
                          <span className="tabular-nums">{count}</span>
                        </span>
                        <span className="mt-1 block h-3 border-l border-muted" aria-hidden="true">
                          <span
                            className="block h-full rounded-r-[4px] bg-walnut"
                            style={{ width: `${(count / most) * 100}%` }}
                          />
                        </span>
                      </li>
                    )
                  })}
                </ul>
              </figure>
            )
          })}
        </div>
      </Status>
    </section>
  )
}

export const Polls = () => (
  <>
    <List resource={RESOURCES.polls} />
    <Results />
  </>
)

export function Homepage() {
  const { data, error, again } = useLoad(() => run(actions.admin.settings({})))
  const { docs: stories } = useCollection('stories')
  const fields: FieldDef[] = [
    {
      name: 'hero',
      label: 'Opening photo on the family home page',
      kind: 'photo',
      hint: 'A wide one with the whole family works best.',
    },
    { name: 'grandparentsPhoto', label: 'The grandparents’ photo', kind: 'photo' },
    {
      name: 'featuredStoryId',
      label: 'Featured story',
      kind: 'select',
      optional: true,
      options: stories.filter((s) => s.status === 'published').map((s) => ({ value: s.id, label: s.title })),
    },
    { name: 'banner', label: 'Message across the top', kind: 'text', hint: 'Empty means no message.' },
    {
      name: 'festivalTheme',
      label: 'Festival colours',
      kind: 'select',
      options: [
        { value: 'auto', label: 'Follow the festival dates' },
        { value: 'off', label: 'Off' },
        ...FESTIVALS.map((value) => ({ value, label: sentence(value) })),
      ],
    },
  ]
  return (
    <>
      <Heading title="Home page" />
      <Status ready={data !== null} error={error} retry={again}>
        {data && (
          <Form fields={fields} start={data.site} onSave={(values) => run(actions.admin.saveSite(values))} />
        )}
      </Status>
    </>
  )
}
