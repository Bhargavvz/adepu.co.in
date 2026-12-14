export const ROLES = ['member', 'editor', 'admin', 'owner'] as const
export type Role = (typeof ROLES)[number]

export interface Viewer {
  uid: string
  email: string
  role: Role
  memberId: string | null
  /** Seconds since epoch of the real sign-in, not of the session cookie. */
  authTime: number
}

export const isRole = (value: unknown): value is Role => ROLES.includes(value as Role)

export const hasRole = (viewer: Viewer | null | undefined, atLeast: Role): viewer is Viewer =>
  Boolean(viewer) && ROLES.indexOf((viewer as Viewer).role) >= ROLES.indexOf(atLeast)
