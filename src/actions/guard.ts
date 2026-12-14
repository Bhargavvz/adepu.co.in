import { type ActionAPIContext, ActionError } from 'astro:actions'
import { isRecent } from '@/server/auth'
import { hasRole, type Role, type Viewer } from '@/shared/roles'

export function need(context: ActionAPIContext, role: Role): Viewer {
  const viewer = context.locals.viewer
  if (!viewer) throw new ActionError({ code: 'UNAUTHORIZED', message: 'Please sign in again.' })
  if (!hasRole(viewer, role)) throw new ActionError({ code: 'FORBIDDEN', message: 'You cannot do this.' })
  return viewer
}

/** Deleting people, changing roles and restoring backups need a sign-in from the last five minutes. */
export function needRecent(viewer: Viewer) {
  if (!isRecent(viewer.authTime)) {
    throw new ActionError({ code: 'PRECONDITION_FAILED', message: 'Sign in again to confirm it is you.' })
  }
}

export const invalid = (message: string) => new ActionError({ code: 'BAD_REQUEST', message })
export const gone = () => new ActionError({ code: 'NOT_FOUND', message: 'This no longer exists.' })
