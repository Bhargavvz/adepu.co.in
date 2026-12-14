import { actions } from 'astro:actions'
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import type { Collection, Doc } from '@/shared/schemas'
import { confirm, toast } from './feedback'

type Answer<T> = Promise<{ data?: T | undefined; error?: (Error & { code?: string }) | undefined }>

/** Unwraps an action. When the server wants a fresh sign-in, offers to go and do that. */
export async function run<T>(answer: Answer<T>): Promise<T> {
  const { data, error } = await answer
  if (!error) return data as T
  if (error.code === 'PRECONDITION_FAILED') {
    const go = await confirm(
      'Is it you?',
      'This needs a sign-in from the last five minutes.',
      'Sign in again',
    )
    if (go) location.assign(`/login?reauth=1&next=${encodeURIComponent(location.pathname)}`)
  }
  if (error.code === 'UNAUTHORIZED') location.assign(`/login?next=${encodeURIComponent(location.pathname)}`)
  throw error
}

export const complain = (error: unknown) =>
  toast(error instanceof Error ? error.message : 'That did not work. Please try again.', { bad: true })

/** Runs something and reports failure. Returns true when it worked. */
export async function attempt(work: () => Promise<unknown>, done?: string): Promise<boolean> {
  try {
    await work()
    if (done) toast(done)
    return true
  } catch (error) {
    complain(error)
    return false
  }
}

// One shared copy of each collection, so every screen shows the same thing and edits appear at once.
interface Shelf {
  docs: Doc<Collection>[] | null
  error: Error | null
  loading: boolean
}
const EMPTY: Shelf = { docs: null, error: null, loading: false }
const shelves = new Map<Collection, Shelf>()
const listeners = new Set<() => void>()
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
const put = (name: Collection, shelf: Partial<Shelf>) => {
  shelves.set(name, { ...(shelves.get(name) ?? EMPTY), ...shelf })
  for (const listener of listeners) listener()
}

export async function reload(name: Collection) {
  put(name, { loading: true, error: null })
  try {
    put(name, {
      docs: (await run(actions.admin.list({ collection: name }))) as unknown as Doc<Collection>[],
      loading: false,
    })
  } catch (error) {
    put(name, { error: error as Error, loading: false })
  }
}

export function useCollection<C extends Collection>(name: C) {
  const shelf = useSyncExternalStore(subscribe, () => shelves.get(name) ?? EMPTY)
  useEffect(() => {
    const now = shelves.get(name)
    if (!now?.docs && !now?.loading) reload(name)
  }, [name])
  return { docs: (shelf.docs ?? []) as unknown as Doc<C>[], ready: shelf.docs !== null, error: shelf.error }
}

const docsOf = (name: Collection) => shelves.get(name)?.docs ?? []

/** Shows the change at once and takes it back if the server refuses. */
export async function save(
  name: Collection,
  id: string | undefined,
  data: Record<string, unknown>,
): Promise<string> {
  const before = docsOf(name)
  if (id)
    put(name, { docs: before.map((doc) => (doc.id === id ? ({ ...doc, ...data } as Doc<Collection>) : doc)) })
  try {
    const saved = await run(actions.admin.save({ collection: name, ...(id && { id }), data }))
    if (!id) await reload(name)
    return saved.id
  } catch (error) {
    put(name, { docs: before })
    throw error
  }
}

export async function remove(name: Collection, ids: string[], label: string) {
  const before = docsOf(name)
  put(name, { docs: before.filter((doc) => !ids.includes(doc.id)) })
  try {
    await run(actions.admin.remove({ collection: name, ids }))
    toast(`${label} moved to the trash.`, {
      undo: () =>
        attempt(async () => {
          await run(actions.admin.restore({ collection: name, ids }))
          await reload(name)
        }, 'Restored.'),
    })
  } catch (error) {
    put(name, { docs: before })
    complain(error)
  }
}

export async function reorder(
  name: Parameters<typeof actions.admin.reorder>[0]['collection'],
  ids: string[],
) {
  const before = docsOf(name)
  put(name, {
    docs: before.map((doc) =>
      ids.includes(doc.id) ? ({ ...doc, order: ids.indexOf(doc.id) } as Doc<Collection>) : doc,
    ),
  })
  if (!(await attempt(() => run(actions.admin.reorder({ collection: name, ids })))))
    put(name, { docs: before })
}

/** For screens that load one answer instead of a collection. */
export function useLoad<T>(load: () => Promise<T>) {
  const [state, setState] = useState<{ data: T | null; error: Error | null }>({ data: null, error: null })
  // biome-ignore lint/correctness/useExhaustiveDependencies: the loader is fixed for each screen
  const again = useCallback(
    () =>
      load().then(
        (data) => setState({ data, error: null }),
        (error: Error) => setState((old) => ({ ...old, error })),
      ),
    [],
  )
  useEffect(() => {
    again()
  }, [again])
  return { ...state, again }
}
