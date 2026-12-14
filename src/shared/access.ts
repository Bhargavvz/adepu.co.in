import type { Role } from './roles'

// Open to everyone. Pages and endpoints here must still check what they return.
const PUBLIC = new Set(['/', '/about', '/tree', '/login', '/privacy', '/offline', '/404', '/500', '/stories'])
const PUBLIC_PREFIXES = [
  '/stories/',
  '/og/',
  '/media/',
  '/_server-islands/',
  '/_image',
  '/api/csrf',
  '/api/session',
  '/api/health',
]

const ADMIN_ONLY = ['members', 'relationships', 'branches', 'invites', 'settings', 'emails', 'audit', 'trash']
const OWNER_ONLY = ['backups']

/** The role a path needs, or null when it is public. */
export function roleFor(path: string): Role | null {
  if (PUBLIC.has(path) || PUBLIC_PREFIXES.some((prefix) => path.startsWith(prefix))) return null
  if (path === '/styleguide') return 'owner'
  if (path.startsWith('/api/admin/')) return 'owner'
  if (path === '/admin' || path.startsWith('/admin/')) {
    const screen = path.split('/')[2] ?? ''
    if (OWNER_ONLY.includes(screen)) return 'owner'
    return ADMIN_ONLY.includes(screen) ? 'admin' : 'editor'
  }
  return 'member'
}
