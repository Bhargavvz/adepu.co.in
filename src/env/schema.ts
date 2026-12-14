import { envField } from 'astro/config'

const publicString = { context: 'client', access: 'public' } as const
const secretString = { context: 'server', access: 'secret' } as const

export const envSchema = {
  OWNER_EMAILS: envField.string(secretString),
  FIREBASE_SERVICE_ACCOUNT: envField.string({ ...secretString, optional: true }),

  PUBLIC_USE_EMULATORS: envField.boolean({ ...publicString, default: false }),
  PUBLIC_FIREBASE_API_KEY: envField.string(publicString),
  PUBLIC_FIREBASE_AUTH_DOMAIN: envField.string(publicString),
  PUBLIC_FIREBASE_PROJECT_ID: envField.string(publicString),
  PUBLIC_FIREBASE_STORAGE_BUCKET: envField.string(publicString),
  PUBLIC_FIREBASE_APP_ID: envField.string(publicString),
  PUBLIC_RECAPTCHA_SITE_KEY: envField.string({ ...publicString, optional: true }),
  PUBLIC_SENTRY_DSN: envField.string({ ...publicString, optional: true }),
  PUBLIC_PLAUSIBLE_DOMAIN: envField.string({ ...publicString, optional: true }),
}
