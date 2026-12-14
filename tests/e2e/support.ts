import { type APIRequestContext, test as base, expect, type Page } from '@playwright/test'
import { deleteApp, initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { FieldValue, getFirestore } from 'firebase-admin/firestore'

process.env.FIRESTORE_EMULATOR_HOST ??= '127.0.0.1:8080'
process.env.FIREBASE_AUTH_EMULATOR_HOST ??= '127.0.0.1:9099'

export type Person = 'owner' | 'admin' | 'editor' | 'member' | 'stranger'
const PASSWORD = 'only-for-the-emulator'
const emailOf = (who: Person) => `${who}@example.com`

async function idToken(request: APIRequestContext, email: string): Promise<string> {
  const url = `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-key`
  const response = await request.post(url, { data: { email, password: PASSWORD, returnSecureToken: true } })
  return (await response.json()).idToken
}

/** Makes the account and its invite in the emulators, then opens a real session through the site's own endpoints. */
export async function signIn(page: Page, who: Person): Promise<number> {
  const app = initializeApp({ projectId: 'demo-adepu' }, `${who}-${Date.now()}-${Math.random()}`)
  const email = emailOf(who)
  try {
    await getAuth(app)
      .createUser({ email, password: PASSWORD, emailVerified: true })
      .catch((error) => {
        if (error.code !== 'auth/email-already-exists') throw error
      })
    if (who !== 'owner' && who !== 'stranger') {
      await getFirestore(app)
        .collection('invites')
        .doc(email)
        .set({
          email,
          role: who,
          memberId: who === 'member' ? 'adepu-shiva-bhargava-nishanth' : null,
          state: 'invited',
          lastSignInAt: null,
          createdAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
          updatedBy: 'test',
          deletedAt: null,
        })
    }
  } finally {
    await deleteApp(app)
  }

  // The page itself calls the endpoints, so cookies behave as they do for a visitor.
  await page.goto('/login')
  for (let attempt = 0; ; attempt++) {
    const token = await idToken(page.request, email)
    const { status, body } = await page.evaluate(async (idToken) => {
      const { token: csrf } = await fetch('/api/csrf').then((r) => r.json())
      const response = await fetch('/api/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken, csrf }),
      })
      return { status: response.status, body: await response.json() }
    }, token)
    if (!body.refresh || attempt > 1) return status
  }
}

/** Fails the test when the page logs an error, which is also how a blocked script or style shows up. */
export const test = base.extend<{ errors: string[] }>({
  errors: [
    async ({ page }, use) => {
      const errors: string[] = []
      page.on('console', (message) => message.type() === 'error' && errors.push(message.text()))
      page.on('pageerror', (error) => errors.push(error.message))
      await use(errors)
      expect(errors).toEqual([])
    },
    { auto: true },
  ],
})
export { expect }
