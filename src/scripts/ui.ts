import { PUBLIC_SENTRY_DSN } from 'astro:env/client'
import { NO_PERSONAL_DATA } from '@/lib/privacy'

// Small behaviours every page shares. Anything heavy is fetched only when someone asks for it.
const root = document.documentElement

for (const form of document.querySelectorAll<HTMLFormElement>('[data-display]')) {
  for (const name of ['theme', 'text'] as const) {
    const current = form.querySelector<HTMLInputElement>(`[name=${name}][value="${root.dataset[name]}"]`)
    if (current) current.checked = true
  }
  form.addEventListener('change', (event) => {
    const { name, value } = event.target as HTMLInputElement
    root.dataset[name] = value
    localStorage.setItem(name, value)
  })
}

const signOut = document.querySelector<HTMLButtonElement>('[data-sign-out]')
signOut?.addEventListener('click', async () => {
  signOut.disabled = true
  const response = await fetch('/api/session', { method: 'DELETE' }).catch(() => null)
  if (!response?.ok) {
    signOut.disabled = false
    return
  }
  // Pages kept for offline reading are private, so they leave together with the person.
  for (const key of await caches.keys()) await caches.delete(key)
  location.assign('/')
})

const signedIn = signOut !== null
if (signedIn) {
  const search = () => import('@/islands/search').then(({ openSearch }) => openSearch())
  document.querySelector('[data-search]')?.addEventListener('click', search)
  addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault()
      search()
    }
  })
  if ('serviceWorker' in navigator && import.meta.env.PROD) navigator.serviceWorker.register('/sw.js')
}

// Error reporting costs nothing until there is an error.
if (PUBLIC_SENTRY_DSN) {
  const report = (error: unknown) =>
    import('@sentry/browser').then((Sentry) => {
      if (!Sentry.getClient()) {
        Sentry.init({
          dsn: PUBLIC_SENTRY_DSN as string,
          dataCollection: NO_PERSONAL_DATA,
          defaultIntegrations: false,
        })
      }
      Sentry.captureException(error)
    })
  addEventListener('error', (event) => report(event.error))
  addEventListener('unhandledrejection', (event) => report(event.reason))
}
