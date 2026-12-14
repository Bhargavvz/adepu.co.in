import { PUBLIC_SENTRY_DSN } from 'astro:env/client'
import * as Sentry from '@sentry/node'
import { NO_PERSONAL_DATA } from '@/lib/privacy'

if (PUBLIC_SENTRY_DSN) {
  Sentry.init({
    dsn: PUBLIC_SENTRY_DSN,
    dataCollection: NO_PERSONAL_DATA,
    // Family names and emails stay out of error reports.
    beforeSend(event) {
      delete event.user
      delete event.request
      delete event.breadcrumbs
      return event
    },
  })
}

export function captureError(error: unknown) {
  console.error(error)
  if (PUBLIC_SENTRY_DSN) Sentry.captureException(error)
}
