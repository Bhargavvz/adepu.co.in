import type { APIContext, APIRoute } from 'astro'
import { z } from 'zod'
import { accessFor, clearSession, isRecent, SESSION_MS, writeSession } from '@/server/auth'
import { appCheck, auth, db, emulated } from '@/server/firebase'

const body = z.object({ idToken: z.string().min(1).max(8192), csrf: z.uuid() })
const refuse = (status: number, error: string) => Response.json({ error }, { status })

async function fromOurSite({ request }: APIContext): Promise<boolean> {
  if (emulated) return true
  try {
    await appCheck.verifyToken(request.headers.get('X-Firebase-AppCheck') ?? '')
    return true
  } catch {
    return false
  }
}

export const POST: APIRoute = async (context) => {
  const parsed = body.safeParse(await context.request.json().catch(() => null))
  if (!parsed.success) return refuse(400, 'bad-request')
  if ((await context.session?.get('csrf')) !== parsed.data.csrf) return refuse(403, 'csrf')
  if (!(await fromOurSite(context))) return refuse(403, 'app-check')

  const token = await auth.verifyIdToken(parsed.data.idToken, true).catch(() => null)
  const email = token?.email?.toLowerCase()
  if (!token || !email || !token.email_verified) return refuse(401, 'invalid-token')
  // Custom tokens are minted from an existing session for uploads. Accepting one here would let a
  // stolen session renew itself and pass the "signed in recently" check.
  if (token.firebase.sign_in_provider === 'custom') return refuse(401, 'invalid-token')
  if (!isRecent(token.auth_time)) return refuse(401, 'stale')

  const access = await accessFor(email)
  if (!access) {
    await auth.setCustomUserClaims(token.uid, null)
    await auth.revokeRefreshTokens(token.uid)
    return refuse(403, 'not-invited')
  }

  if (token.role !== access.role || (token.memberId ?? null) !== access.memberId) {
    await auth.setCustomUserClaims(token.uid, access)
    // The cookie copies its claims from the ID token, so the browser has to fetch a fresh one first.
    return Response.json({ refresh: true })
  }

  writeSession(
    context.cookies,
    await auth.createSessionCookie(parsed.data.idToken, { expiresIn: SESSION_MS }),
  )
  context.session?.destroy()
  const invite = db.collection('invites').doc(email)
  if ((await invite.get()).exists) {
    await invite.update({ state: 'joined', lastSignInAt: new Date().toISOString() })
  }
  return Response.json({ ok: true })
}

export const DELETE: APIRoute = async ({ cookies, locals }) => {
  if (locals.viewer) await auth.revokeRefreshTokens(locals.viewer.uid)
  clearSession(cookies)
  return new Response(null, { status: 204 })
}
