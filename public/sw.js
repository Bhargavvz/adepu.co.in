// Keeps the last pages someone opened, so the site still helps when the signal does not.
// The network always comes first: private pages must not outlive a lost invitation while online.
const PAGES = 'pages-v1'
const ASSETS = 'assets-v1'
const KEEP = { [PAGES]: 30, [ASSETS]: 300 }
const NEVER = /^\/(?:te\/)?(?:admin|api|login)(?:\/|$)/

const offlinePage = (path) => (path.startsWith('/te/') || path === '/te' ? '/te/offline' : '/offline')

async function keep(name, request, response) {
  const cache = await caches.open(name)
  await cache.delete(request)
  await cache.put(request, response)
  // Keys come back in the order they were added, so the first ones are the oldest.
  const old = (await cache.keys()).filter((key) => !/\/offline$/.test(new URL(key.url).pathname))
  for (const key of old.slice(0, Math.max(0, old.length - KEEP[name]))) await cache.delete(key)
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      for (const path of ['/offline', '/te/offline']) {
        const response = await fetch(path)
        const html = await response.clone().text()
        await (await caches.open(PAGES)).put(path, response)
        const files = new Set(html.match(/\/_astro\/[^"')\s>]+/g))
        await (await caches.open(ASSETS)).addAll([...files])
      }
      await self.skipWaiting()
    })(),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) if (!(key in KEEP)) await caches.delete(key)
      await self.registration.navigationPreload?.enable()
      await self.clients.claim()
    })(),
  )
})

async function page(event, url) {
  try {
    const response = (await event.preloadResponse) ?? (await fetch(event.request))
    if (response.ok && !response.redirected && !NEVER.test(url.pathname)) {
      event.waitUntil(keep(PAGES, event.request, response.clone()))
    }
    return response
  } catch {
    const kept = NEVER.test(url.pathname) ? null : await caches.match(event.request, { ignoreVary: true })
    return kept ?? (await caches.match(offlinePage(url.pathname))) ?? Response.error()
  }
}

/** Built files carry a hash in their name, so a kept copy is always right. */
async function asset(event) {
  const kept = await caches.match(event.request)
  if (kept) return kept
  const response = await fetch(event.request)
  if (response.ok) event.waitUntil(keep(ASSETS, event.request, response.clone()))
  return response
}

async function photo(event) {
  try {
    const response = await fetch(event.request)
    if (response.ok) event.waitUntil(keep(ASSETS, event.request, response.clone()))
    return response
  } catch {
    return (await caches.match(event.request)) ?? Response.error()
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== location.origin) return
  if (request.mode === 'navigate') event.respondWith(page(event, url))
  else if (url.pathname.startsWith('/_astro/')) event.respondWith(asset(event))
  else if (/^\/media\/[^/]+\/(?:480|960)\./.test(url.pathname)) event.respondWith(photo(event))
})
