import { useMemo, useState } from 'react'
import { layoutTree } from '@/lib/tree-layout'
import { Family } from '@/shared/kinship'
import type { Relationship } from '@/shared/schemas'
import { attempt, reload, remove, save, useCollection } from '../data'
import { confirm } from '../feedback'
import { Heading, Status } from '../ui'

const SCALE = 0.75

export default function Relationships() {
  const people = useCollection('members')
  const links = useCollection('relationships')
  const [first, setFirst] = useState<string | null>(null)
  const [second, setSecond] = useState<string | null>(null)
  const [type, setType] = useState<Relationship['type']>('parentOf')
  const [busy, setBusy] = useState(false)

  const family = useMemo(() => new Family(people.docs, links.docs), [people.docs, links.docs])
  const name = (id: string) => family.people.get(id)?.displayName ?? 'Someone deleted'
  const layout = useMemo(() => {
    const root = [...people.docs]
      .filter((m) => m.generation === 1 && family.children(m.id).length > 0)
      .sort((a, b) => a.order - b.order)[0]
    return root ? layoutTree(family, root.id) : null
  }, [people.docs, family])
  const loose = people.docs.filter((m) => !layout?.people.some((p) => p.id === m.id))

  const pick = (id: string) => {
    if (id === first) {
      setFirst(second)
      setSecond(null)
    } else if (id === second) setSecond(null)
    else if (!first) setFirst(id)
    else setSecond(id)
  }
  const problem = first && second ? family.problemWith({ from: first, to: second, type }) : null
  const add = async () => {
    setBusy(true)
    const ok = await attempt(
      () => save('relationships', undefined, { from: first, to: second, type, since: null }),
      'Linked.',
    )
    setBusy(false)
    if (ok) {
      setFirst(null)
      setSecond(null)
    }
  }
  const says = (link: Pick<Relationship, 'from' | 'to' | 'type'>) =>
    link.type === 'parentOf'
      ? `${name(link.from)} is a parent of ${name(link.to)}`
      : `${name(link.from)} is married to ${name(link.to)}`
  const related = links.docs.filter((l) => !first || [l.from, l.to].includes(first))

  const person = (id: string) => (
    <button
      type="button"
      className={`min-h-11 w-full rounded-sm border px-0.5 text-[0.75rem] leading-tight ${
        id === first
          ? 'border-ink bg-ink text-paper'
          : id === second
            ? 'border-kumkum bg-kumkum text-paper'
            : 'border-muted bg-sheet'
      }`}
      aria-pressed={id === first || id === second}
      onClick={() => pick(id)}
    >
      {name(id)}
    </button>
  )

  return (
    <>
      <Heading title="Relationships" />
      <Status
        ready={people.ready && links.ready}
        error={people.error ?? links.error}
        retry={() => {
          reload('members')
          reload('relationships')
        }}
        empty={people.docs.length < 2 && 'Add at least two members first.'}
      >
        <p className="mb-4">Pick two people on the tree, then say how they are related.</p>
        {layout && (
          // biome-ignore lint/a11y/noNoninteractiveTabindex: a scrolling region must be reachable by keyboard
          <section className="overflow-auto border border-edge" aria-label="Family tree" tabIndex={0}>
            <div
              className="relative"
              style={{ width: layout.box.width * SCALE, height: layout.box.height * SCALE }}
            >
              <svg
                className="absolute inset-0 size-full text-muted"
                viewBox={`${layout.box.x} ${layout.box.y} ${layout.box.width} ${layout.box.height}`}
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                aria-hidden="true"
              >
                {layout.links.map((link) => (
                  // The public drawing stops below the name; here the line runs on to the box.
                  <path key={link.child} d={`${link.d}v-74`} />
                ))}
                {layout.couples.map((c) => (
                  <path key={c.key} d={`M${c.x1} ${c.y}H${c.x2}`} />
                ))}
              </svg>
              {layout.people.map((p) => (
                <div
                  key={p.id}
                  className="absolute w-[5.4rem] -translate-x-1/2 -translate-y-1/2"
                  style={{ left: (p.x - layout.box.x) * SCALE, top: (p.y - layout.box.y) * SCALE }}
                >
                  {person(p.id)}
                </div>
              ))}
            </div>
          </section>
        )}
        {loose.length > 0 && (
          <section className="mt-6">
            <h2 className="text-xl">Not on the tree yet</h2>
            <ul className="mt-3 flex flex-wrap gap-2">
              {loose.map((m) => (
                <li key={m.id} className="w-28">
                  {person(m.id)}
                </li>
              ))}
            </ul>
          </section>
        )}

        <section
          className="mt-6 flex flex-wrap items-center gap-3 border border-muted p-4"
          aria-live="polite"
        >
          <strong>{first ? name(first) : 'First person'}</strong>
          <select
            className="input w-auto"
            aria-label="Relationship"
            value={type}
            onChange={(e) => setType(e.target.value as typeof type)}
          >
            <option value="parentOf">is a parent of</option>
            <option value="spouseOf">is married to</option>
          </select>
          <strong>{second ? name(second) : 'second person'}</strong>
          <button
            type="button"
            className="button quiet"
            disabled={!second}
            onClick={() => {
              setFirst(second)
              setSecond(first)
            }}
          >
            Swap
          </button>
          <button
            type="button"
            className="button"
            disabled={!first || !second || Boolean(problem) || busy}
            onClick={add}
          >
            Link them
          </button>
          {problem && <p className="error basis-full">{problem}</p>}
        </section>

        <section className="mt-8">
          <h2 className="text-2xl">{first ? `Links of ${name(first)}` : 'All links'}</h2>
          {related.length === 0 && <p className="mt-2">No links yet.</p>}
          <ul className="mt-3 divide-y divide-edge">
            {related.map((link) => (
              <li key={link.id} className="flex items-center justify-between gap-3 py-1">
                {says(link)}
                <button
                  type="button"
                  className="button quiet"
                  aria-label={`Remove: ${says(link)}`}
                  onClick={async () => {
                    if (
                      await confirm(
                        'Remove this link?',
                        `${says(link)}. The people themselves stay.`,
                        'Remove',
                      )
                    ) {
                      remove('relationships', [link.id], 'The link')
                    }
                  }}
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        </section>
      </Status>
    </>
  )
}
