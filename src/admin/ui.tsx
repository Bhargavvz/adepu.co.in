import { type ReactNode, useSyncExternalStore } from 'react'

const listeners = new Set<() => void>()
const notify = () => {
  for (const listener of listeners) listener()
}
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  window.addEventListener('popstate', listener)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('popstate', listener)
  }
}
/** The part after /admin/, such as "members". Empty on the dashboard. */
export const useScreen = () => useSyncExternalStore(subscribe, () => location.pathname.split('/')[2] ?? '')

export function go(screen: string) {
  history.pushState(null, '', screen ? `/admin/${screen}` : '/admin')
  notify()
  scrollTo(0, 0)
}

export function ScreenLink({
  to,
  children,
  className,
}: {
  to: string
  children: ReactNode
  className?: string
}) {
  const current = useScreen() === to
  return (
    <a
      href={to ? `/admin/${to}` : '/admin'}
      className={className}
      aria-current={current ? 'page' : undefined}
      onClick={(event) => {
        if (event.ctrlKey || event.metaKey || event.shiftKey) return
        event.preventDefault()
        go(to)
      }}
    >
      {children}
    </a>
  )
}

export const Heading = ({ title, children }: { title: string; children?: ReactNode }) => (
  <div className="mb-6 flex flex-wrap items-center gap-3">
    <h1 className="mr-auto text-4xl">{title}</h1>
    {children}
  </div>
)

/** Loading, failed or empty. Shows the children only when there is something to show. */
export function Status({
  ready,
  error,
  empty,
  retry,
  children,
}: {
  ready: boolean
  error: Error | null
  empty?: string | false | undefined
  retry: () => void
  children: ReactNode
}) {
  if (error && !ready) {
    return (
      <div role="alert">
        <p>This did not load. {error.message}</p>
        <button type="button" className="button quiet mt-3" onClick={retry}>
          Try again
        </button>
      </div>
    )
  }
  if (!ready) return <p role="status">Loading…</p>
  if (empty) return <p className="max-w-prose border border-dashed border-muted p-6">{empty}</p>
  return children
}

export const when = (iso: string) =>
  new Date(iso).toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })

export const sentence = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

export const bytes = (value: number) =>
  value < 1024 ** 3 ? `${Math.round(value / 1024 ** 2)} MB` : `${(value / 1024 ** 3).toFixed(1)} GB`
