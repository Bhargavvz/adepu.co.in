import { select } from 'd3-selection'
import { type D3ZoomEvent, type ZoomBehavior, zoom, zoomIdentity } from 'd3-zoom'
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { kinScript, type Locale, localPath, t } from '@/i18n'
import { layoutTree, pathEdges } from '@/lib/tree-layout'
import { imageUrl } from '@/shared/images'
import { Family } from '@/shared/kinship'
import { kolam } from '@/shared/kolam'
import type { Member, Relationship } from '@/shared/schemas'
import { Icon } from './Icon'

type Person = Pick<
  Member,
  | 'id'
  | 'slug'
  | 'displayName'
  | 'fullName'
  | 'gender'
  | 'generation'
  | 'branchId'
  | 'birthDate'
  | 'order'
  | 'photo'
>
interface Props {
  people: Person[]
  links: Pick<Relationship, 'from' | 'to' | 'type'>[]
  branches: { id: string; name: string; color: string }[]
  locale: Locale
  me: string | null
}

const FACE = 44

function Face({ person, clip }: { person: Person; clip: string }) {
  const { size, dots, loops } = useMemo(() => kolam(person.id, 2), [person.id])
  if (person.photo) {
    return (
      <image
        href={imageUrl(person.photo.path, person.photo.w, 480)}
        x={-FACE}
        y={-FACE}
        width={FACE * 2}
        height={FACE * 2}
        preserveAspectRatio="xMidYMid slice"
        clipPath={`url(#${clip})`}
      />
    )
  }
  const scale = (FACE * 1.45) / size
  return (
    <g transform={`scale(${scale}) translate(${-size / 2} ${-size / 2})`} className="kolam">
      {loops.map((d) => (
        <path key={d} d={d} />
      ))}
      {dots.map((dot) => (
        <circle key={`${dot.x},${dot.y}`} cx={dot.x} cy={dot.y} r={1.1} />
      ))}
    </g>
  )
}

export default function FamilyTree({ people, links, branches, locale, me }: Props) {
  const words = t(locale)
  const clip = useId()
  const family = useMemo(() => new Family(people, links), [people, links])
  const byId = useMemo(() => new Map(people.map((p) => [p.id, p])), [people])
  const root = useMemo(
    () => people.find((p) => p.generation === 1 && family.children(p.id).length > 0) ?? people[0],
    [people, family],
  )
  const layout = useMemo(() => (root ? layoutTree(family, root.id) : null), [family, root])
  const colors = useMemo(
    () => new Map(branches.map((branch, i) => [branch.id, `var(--color-branch-${(i % 5) + 1})`])),
    [branches],
  )
  const colorOf = (id: string) => colors.get(byId.get(id)?.branchId ?? '') ?? 'var(--color-walnut)'

  const [branch, setBranch] = useState<string | null>(null)
  const [first, setFirst] = useState(me ?? '')
  const [second, setSecond] = useState('')
  const kin = first && second ? family.relate(first, second) : null
  const back = kin ? family.relate(second, first) : null
  const onPath = useMemo(() => new Set(kin?.path), [kin])
  const edges = useMemo(() => (kin ? pathEdges(family, kin.path) : new Set<string>()), [family, kin])

  const svg = useRef<SVGSVGElement>(null)
  const canvas = useRef<SVGGElement>(null)
  const view = useRef<SVGRectElement>(null)
  const behaviour = useRef<ZoomBehavior<SVGSVGElement, unknown> | null>(null)
  const calm = useRef(false)

  /** Moves the canvas so this box fills the view. */
  const show = useCallback(
    (box: { x: number; y: number; width: number; height: number }, instant = false) => {
      const element = svg.current
      if (!element || !behaviour.current) return
      const { clientWidth, clientHeight } = element
      const scale = Math.min(1.4, clientWidth / box.width, clientHeight / box.height)
      const transform = zoomIdentity
        .translate(clientWidth / 2, clientHeight / 2)
        .scale(scale)
        .translate(-(box.x + box.width / 2), -(box.y + box.height / 2))
      const target = select(element)
      if (instant || calm.current) target.call(behaviour.current.transform, transform)
      // d3-zoom adds transition() to selections, but its types do not say so.
      else
        (target as unknown as { transition(): { duration(ms: number): typeof target } })
          .transition()
          .duration(400)
          .call(behaviour.current.transform as never, transform)
    },
    [],
  )

  useEffect(() => {
    const element = svg.current
    if (!element || !layout) return
    calm.current = matchMedia('(prefers-reduced-motion: reduce)').matches
    const { box } = layout
    behaviour.current = zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.15, 3])
      .translateExtent([
        [box.x - 300, box.y - 300],
        [box.x + box.width + 300, box.y + box.height + 300],
      ])
      .on('zoom', ({ transform }: D3ZoomEvent<SVGSVGElement, unknown>) => {
        canvas.current?.setAttribute('transform', transform.toString())
        const rect = view.current
        if (!rect) return
        rect.setAttribute('x', String(transform.invertX(0)))
        rect.setAttribute('y', String(transform.invertY(0)))
        rect.setAttribute('width', String(element.clientWidth / transform.k))
        rect.setAttribute('height', String(element.clientHeight / transform.k))
      })
    select(element).call(behaviour.current).on('dblclick.zoom', null)
    // On a phone the whole tree would be too small to read, so start at the root and let people move up.
    const narrow = element.clientWidth < 700
    show(narrow ? { x: -190, y: -140, width: 380, height: 300 } : box, true)
    return () => {
      select(element).on('.zoom', null)
    }
  }, [layout, show])

  const focusOn = useCallback(
    (ids: string[]) => {
      const spots = layout?.people.filter((p) => ids.includes(p.id)) ?? []
      if (spots.length === 0) return
      const xs = spots.map((p) => p.x)
      const ys = spots.map((p) => p.y)
      const x = Math.min(...xs) - 120
      const y = Math.min(...ys) - 110
      show({ x, y, width: Math.max(...xs) + 120 - x, height: Math.max(...ys) + 130 - y })
    },
    [layout, show],
  )

  const pickBranch = (id: string | null) => {
    setBranch(id)
    if (id) focusOn(people.filter((p) => p.branchId === id).map((p) => p.id))
    else if (layout) show(layout.box)
  }
  const pair = (a: string, b: string) => {
    setFirst(a)
    setSecond(b)
    const path = a && b ? family.relate(a, b)?.path : null
    if (path) focusOn(path)
  }
  const zoomBy = (factor: number) => {
    if (svg.current && behaviour.current) select(svg.current).call(behaviour.current.scaleBy, factor)
  }

  if (!layout) return <p className="wrap py-12">{words.members.none}</p>

  const faded = (id: string) =>
    (kin !== null && !onPath.has(id)) ||
    (branch !== null && byId.get(id)?.branchId !== branch && !onPath.has(id))
  const term = (value: string | null) => (value ? (locale === 'te' ? kinScript(value) : value) : null)
  const name = (id: string) => byId.get(id)?.displayName ?? ''
  const options = people.map((p) => (
    <option key={p.id} value={p.id}>
      {p.fullName}
    </option>
  ))

  return (
    <div>
      <div className="wrap py-4">
        <div className="choices">
          <button
            type="button"
            className="chip"
            aria-pressed={branch === null}
            onClick={() => pickBranch(null)}
          >
            {words.common.all}
          </button>
          {branches.map((b) => (
            <button
              key={b.id}
              type="button"
              className="chip"
              aria-pressed={branch === b.id}
              onClick={() => pickBranch(branch === b.id ? null : b.id)}
            >
              <span className="size-3" style={{ background: b.color }} />
              {b.name}
            </button>
          ))}
        </div>
      </div>

      <div className="relative border-y border-edge">
        {/* biome-ignore lint/a11y/useSemanticElements: an svg cannot be a fieldset */}
        <svg
          ref={svg}
          className="block h-[68svh] min-h-96 w-full cursor-grab touch-none active:cursor-grabbing"
          role="group"
          aria-label={words.tree.title}
        >
          <defs>
            <clipPath id={clip}>
              <circle r={FACE} />
            </clipPath>
          </defs>
          <g ref={canvas}>
            {layout.links.map((link) => {
              const lit = edges.has(link.child)
              return (
                <path
                  key={link.child}
                  d={link.d}
                  fill="none"
                  stroke={lit ? 'var(--color-kumkum)' : colorOf(link.child)}
                  strokeWidth={lit ? 9 : 5}
                  strokeLinecap="round"
                  opacity={!lit && faded(link.child) ? 0.2 : 1}
                />
              )
            })}
            {layout.couples.map((couple) => {
              const lit = edges.has(couple.key)
              return (
                <line
                  key={couple.key}
                  x1={couple.x1}
                  x2={couple.x2}
                  y1={couple.y}
                  y2={couple.y}
                  stroke={lit ? 'var(--color-kumkum)' : 'var(--color-gold)'}
                  strokeWidth={lit ? 9 : 4}
                />
              )
            })}
            {layout.people.map(({ id, x, y }) => {
              const person = byId.get(id)
              if (!person) return null
              return (
                <a
                  key={id}
                  href={localPath(locale, `/members/${person.slug}`)}
                  // An SVG link takes these. React's types only know the HTML one.
                  {...({
                    transform: `translate(${x} ${y})`,
                    opacity: faded(id) ? 0.25 : 1,
                    color: colorOf(id),
                  } as object)}
                  className="group outline-none"
                  onFocus={(event) => {
                    // Keyboard users move from person to person, and the canvas follows.
                    if (event.currentTarget.matches(':focus-visible')) focusOn([id])
                  }}
                >
                  <circle
                    r={FACE}
                    fill="var(--color-sheet)"
                    stroke={onPath.has(id) ? 'var(--color-kumkum)' : 'currentColor'}
                    strokeWidth={onPath.has(id) ? 7 : 3}
                    className="group-hover:stroke-kumkum group-focus-visible:stroke-kumkum group-focus-visible:stroke-[8]"
                  />
                  <Face person={person} clip={clip} />
                  <text
                    y={FACE + 24}
                    textAnchor="middle"
                    fill="var(--color-ink)"
                    stroke="var(--color-paper)"
                    strokeWidth={5}
                    paintOrder="stroke"
                    className="font-display text-[19px]"
                  >
                    {person.displayName}
                  </text>
                </a>
              )
            })}
          </g>
        </svg>

        <div className="absolute top-3 right-3 grid gap-2">
          {(
            [
              ['plus', '+', () => zoomBy(1.4)],
              ['minus', '−', () => zoomBy(1 / 1.4)],
              ['reset', words.common.all, () => show(layout.box)],
            ] as const
          ).map(([icon, label, action]) => (
            <button key={icon} type="button" className="chip bg-sheet" aria-label={label} onClick={action}>
              <Icon name={icon} size={18} />
            </button>
          ))}
        </div>

        <svg
          className="absolute bottom-3 left-3 hidden w-56 cursor-pointer border border-edge bg-paper sm:block"
          viewBox={`${layout.box.x} ${layout.box.y} ${layout.box.width} ${layout.box.height}`}
          aria-hidden="true"
          onPointerDown={(event) => {
            const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(
              event.currentTarget.getScreenCTM()?.inverse(),
            )
            if (svg.current && behaviour.current) {
              select(svg.current).call(behaviour.current.translateTo, point.x, point.y)
            }
          }}
        >
          {layout.links.map((link) => (
            <path key={link.child} d={link.d} fill="none" stroke={colorOf(link.child)} strokeWidth={10} />
          ))}
          {layout.people.map((p) => (
            <circle key={p.id} cx={p.x} cy={p.y} r={36} fill={colorOf(p.id)} />
          ))}
          <rect ref={view} fill="none" stroke="var(--color-kumkum)" strokeWidth={14} />
        </svg>
      </div>

      <section className="wrap grid gap-6 py-8 md:grid-cols-12">
        <h2 className="text-title md:col-span-4">{words.tree.related}</h2>
        <div className="grid gap-4 sm:grid-cols-2 md:col-span-8">
          <label className="field">
            <span className="field-label">{words.tree.first}</span>
            <select className="input" value={first} onChange={(event) => pair(event.target.value, second)}>
              <option value="" />
              {options}
            </select>
          </label>
          <label className="field">
            <span className="field-label">{words.tree.second}</span>
            <select className="input" value={second} onChange={(event) => pair(first, event.target.value)}>
              <option value="" />
              {options}
            </select>
          </label>
          <div className="min-h-32 sm:col-span-2" role="status">
            {kin && back && (
              <>
                {[
                  { of: second, to: first, kin },
                  { of: first, to: second, kin: back },
                ].map((line) => (
                  <p key={line.of} className="text-lead">
                    {name(line.of)} → {name(line.to)}:{' '}
                    <strong className="name text-title text-kumkum">
                      {term(line.kin.telugu) ?? line.kin.english}
                    </strong>
                    {line.kin.telugu && <span className="text-muted"> {line.kin.english}</span>}
                  </p>
                ))}
                <p className="label mt-3">{kin.path.map(name).join(' → ')}</p>
                <button type="button" className="link mt-2 min-h-11" onClick={() => pair(first, '')}>
                  {words.common.all}
                </button>
              </>
            )}
          </div>
        </div>
      </section>
    </div>
  )
}
