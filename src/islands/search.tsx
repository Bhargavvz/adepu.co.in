import Fuse from 'fuse.js'
import { useDeferredValue, useEffect, useId, useMemo, useRef, useState } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { localeOf, localPath, t } from '@/i18n'
import type { SearchEntry } from '@/pages/api/search.json'

const locale = localeOf(location.pathname)
const words = t(locale)
const kinds = {
  member: words.nav.members,
  story: words.nav.stories,
  album: words.nav.gallery,
  recipe: words.nav.recipes,
  event: words.nav.events,
  page: '',
} as const

function Palette({ onClose }: { onClose: () => void }) {
  const [entries, setEntries] = useState<SearchEntry[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const dialog = useRef<HTMLDialogElement>(null)
  const listId = useId()
  const typed = useDeferredValue(query.trim())

  useEffect(() => {
    dialog.current?.showModal()
    fetch('/api/search.json')
      .then((response) => (response.ok ? response.json() : Promise.reject(response.status)))
      .then(setEntries)
      .catch(() => setFailed(true))
  }, [])

  const fuse = useMemo(
    () =>
      new Fuse(entries ?? [], {
        keys: [{ name: 'title', weight: 3 }, 'telugu', 'text'],
        threshold: 0.35,
        ignoreLocation: true,
      }),
    [entries],
  )
  const results = useMemo(
    () =>
      typed
        ? fuse.search(typed, { limit: 12 }).map((r) => r.item)
        : (entries ?? []).filter((e) => e.kind === 'member'),
    [fuse, typed, entries],
  )
  const current = results[Math.min(active, results.length - 1)]

  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: a click beside the box closes it, and Escape already does that
    <dialog
      ref={dialog}
      onClose={onClose}
      onClick={(event) => event.target === dialog.current && dialog.current.close()}
      aria-label={words.nav.search}
      className="mx-auto mt-[8dvh] mb-auto w-[min(40rem,calc(100vw-2rem))] border border-muted bg-sheet p-0 text-ink backdrop:bg-ink/50"
    >
      <input
        className="input min-h-14 rounded-none border-0 border-b border-edge text-lead"
        autoFocus
        type="search"
        role="combobox"
        aria-label={words.nav.search}
        aria-expanded={results.length > 0}
        aria-controls={listId}
        aria-activedescendant={current ? `${listId}-${current.href}` : undefined}
        value={query}
        onChange={(event) => {
          setQuery(event.target.value)
          setActive(0)
        }}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault()
            const by = event.key === 'ArrowDown' ? 1 : -1
            setActive(
              (i) => (Math.min(i, results.length - 1) + by + results.length) % Math.max(1, results.length),
            )
          }
          if (event.key === 'Enter' && current) location.assign(localPath(locale, current.href))
        }}
      />
      <div id={listId} role="listbox" aria-label={words.nav.search} className="max-h-[60dvh] overflow-auto">
        {results.map((entry, i) => (
          <a
            key={entry.href}
            id={`${listId}-${entry.href}`}
            role="option"
            aria-selected={entry === current}
            tabIndex={-1}
            href={localPath(locale, entry.href)}
            ref={(element) => {
              if (entry === current && typed) element?.scrollIntoView({ block: 'nearest' })
            }}
            onPointerMove={() => setActive(i)}
            className="flex min-h-12 items-baseline gap-3 border-b border-edge px-4 py-2.5 aria-selected:bg-ink aria-selected:text-paper"
          >
            <span className="font-display text-xl">{entry.title}</span>
            {entry.telugu && <span lang="te">{entry.telugu}</span>}
            <span className="label ml-auto text-current">{kinds[entry.kind]}</span>
          </a>
        ))}
      </div>
      <p role="status" className="p-4 text-muted empty:hidden">
        {failed
          ? words.common.failed
          : entries === null
            ? '…'
            : results.length === 0
              ? words.errors.notFoundTitle
              : ''}
      </p>
    </dialog>
  )
}

let root: Root | null = null

export function openSearch() {
  if (root) return
  const before = document.activeElement as HTMLElement | null
  const host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  root.render(
    <Palette
      onClose={() => {
        root?.unmount()
        root = null
        host.remove()
        before?.focus()
      }}
    />,
  )
}
