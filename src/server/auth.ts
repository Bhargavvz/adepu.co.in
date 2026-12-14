import { OWNER_EMAILS } from 'astro:env/server'
import type { AstroCookies } from 'astro'
import type { DecodedIdToken } from 'firebase-admin/auth'
import { parseOwnerEmails } from '@/env/owners'
import { isRole, type Role, type Viewer } from '@/shared/roles'
import { auth, db } from './firebase'

export const SESSION_COOKIE = '__session'
/** Holds no secret. It only lets the public home page send signed-in family straight to /home. */
export const HINT_COOKIE = 'adepu_in'
export const SESSION_MS = 14 * 24 * 60 * 60 * 1000
const RECENT_SECONDS = 5 * 60

const owners = new Set(parseOwnerEmails(OWNER_EMAILS))
export const isOwner = (email: string) => owners.has(email.toLowerCase())

export const isRecent = (authTime: number) => Date.now() / 1000 - authTime < RECENT_SECONDS

/** The access an email has right now: owner from the environment, anything else from its invite. */
export async function accessFor(email: string): Promise<{ role: Role; memberId: string | null } | null> {
  const invite = await db.collection('invites').doc(email).get()
  const active = invite.exists && invite.get('state') !== 'revoked' && !invite.get('deletedAt')
  const memberId: string | null = active ? (invite.get('memberId') ?? null) : null
  if (isOwner(email)) return { role: 'owner', memberId }
  const role: unknown = active ? invite.get('role') : null
  return isRole(role) && role !== 'owner' ? { role, memberId } : null
}

function toViewer(token: DecodedIdToken): Viewer | null {
  const email = token.email?.toLowerCase()
  if (!email) return null
  const role = isOwner(email) ? 'owner' : token.role
  // An owner claim means nothing once the address has left OWNER_EMAILS.
  if (!isRole(role) || (role === 'owner' && !isOwner(email))) return null
  return { uid: token.uid, email, role, memberId: token.memberId ?? null, authTime: token.auth_time }
}

export async function readViewer(cookies: AstroCookies): Promise<Viewer | null> {
  const cookie = cookies.get(SESSION_COOKIE)?.value
  if (!cookie) {
    if (cookies.has(HINT_COOKIE)) cookies.delete(HINT_COOKIE, { path: '/' })
    return null
  }
  try {
    return toViewer(await auth.verifySessionCookie(cookie, true))
  } catch {
    clearSession(cookies)
    return null
  }
}

export function writeSession(cookies: AstroCookies, value: string) {
  const options = { path: '/', secure: true, sameSite: 'lax', maxAge: SESSION_MS / 1000 } as const
  cookies.set(SESSION_COOKIE, value, { ...options, httpOnly: true })
  cookies.set(HINT_COOKIE, '1', options)
}

export function clearSession(cookies: AstroCookies) {
  cookies.delete(SESSION_COOKIE, { path: '/' })
  cookies.delete(HINT_COOKIE, { path: '/' })
}
