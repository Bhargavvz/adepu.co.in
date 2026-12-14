import { z } from 'zod'
import { parseOwnerEmails } from './owners'

type Env = Record<string, string | undefined>

const serviceAccount = z.object({
  project_id: z.string().min(1),
  client_email: z.email(),
  private_key: z.string().includes('PRIVATE KEY'),
})

const EMULATOR_HOSTS = [
  'FIREBASE_AUTH_EMULATOR_HOST',
  'FIRESTORE_EMULATOR_HOST',
  'FIREBASE_STORAGE_EMULATOR_HOST',
]

function readServiceAccount(encoded: string) {
  try {
    return serviceAccount.safeParse(JSON.parse(Buffer.from(encoded, 'base64').toString('utf8')))
  } catch {
    return undefined
  }
}

/** Rules that span several variables, which astro:env cannot express. Never prints a value. */
export function checkEnv(env: Env): void {
  parseOwnerEmails(env.OWNER_EMAILS)

  const useEmulators = env.PUBLIC_USE_EMULATORS === 'true'

  // The Auth emulator accepts unsigned tokens, so a deployed site using it would let anyone in.
  if (env.VERCEL) {
    const set = EMULATOR_HOSTS.filter((name) => env[name])
    if (useEmulators) set.unshift('PUBLIC_USE_EMULATORS')
    if (set.length > 0) {
      throw new Error(`Emulators must never be used on Vercel. Remove: ${set.join(', ')}.`)
    }
  }

  if (useEmulators) {
    // Firebase treats demo-* projects as offline-only, so local work cannot reach real family data.
    if (!env.PUBLIC_FIREBASE_PROJECT_ID?.startsWith('demo-')) {
      throw new Error('With PUBLIC_USE_EMULATORS=true, PUBLIC_FIREBASE_PROJECT_ID must start with "demo-".')
    }
    return
  }

  if (!env.PUBLIC_RECAPTCHA_SITE_KEY) {
    throw new Error('PUBLIC_RECAPTCHA_SITE_KEY is required when the emulators are off.')
  }
  const account = readServiceAccount(env.FIREBASE_SERVICE_ACCOUNT ?? '')
  if (!account?.success) {
    throw new Error('FIREBASE_SERVICE_ACCOUNT must be a base64-encoded service account JSON file.')
  }
  if (account.data.project_id !== env.PUBLIC_FIREBASE_PROJECT_ID) {
    throw new Error(
      'FIREBASE_SERVICE_ACCOUNT belongs to a different project than PUBLIC_FIREBASE_PROJECT_ID.',
    )
  }
}
