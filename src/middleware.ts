import { defineMiddleware } from 'astro:middleware'
import { localeOf, stripLocale } from '@/i18n'
import { readViewer } from '@/server/auth'
import { captureError } from '@/server/monitoring'
import { getSettings } from '@/server/repo'
import { roleFor } from '@/shared/access'
import { hasRole } from '@/shared/roles'

export const onRequest = defineMiddleware(async (context, next) => {
  const { locals, url, request } = context
  locals.locale = localeOf(url.pathname)
  locals.viewer = null
  locals.settings = null
  if (context.isPrerendered) return next()

  const path = stripLocale(url.pathname).replace(/(.)\/$/, '$1')
  const isPage = request.method === 'GET' && (request.headers.get('accept') ?? '').includes('text/html')

  try {
    locals.viewer = await readViewer(context.cookies)

    const needed = context.routePattern === '/404' ? null : roleFor(path)
    if (needed && !hasRole(locals.viewer, needed)) {
      if (!isPage) return Response.json({ error: 'Sign in first.' }, { status: locals.viewer ? 403 : 401 })
      if (locals.viewer) return context.redirect('/home')
      return context.redirect(`/login?next=${encodeURIComponent(url.pathname + url.search)}`)
    }

    if (isPage && needed) {
      locals.settings = await getSettings()
      if (locals.settings.maintenance && !hasRole(locals.viewer, 'admin')) {
        return new Response('The family site is being looked after. Please come back in a little while.', {
          status: 503,
          headers: { 'Retry-After': '3600', 'Content-Type': 'text/plain; charset=utf-8' },
        })
      }
    }

    const response = await next()
    if (!response.headers.has('Cache-Control')) response.headers.set('Cache-Control', 'private, no-cache')
    if (needed || path.startsWith('/media/')) response.headers.set('X-Robots-Tag', 'noindex, nofollow')
    return response
  } catch (error) {
    captureError(error)
    throw error
  }
})
