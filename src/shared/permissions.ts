import type { Role, Viewer } from './roles'
import { hasRole } from './roles'
import type { Collection, Meta } from './schemas'

/** Who may create, change and delete in each collection. firestore.rules mirrors this table. */
export const WRITE_ROLE: Record<Collection, Role> = {
  members: 'admin',
  relationships: 'admin',
  branches: 'admin',
  invites: 'admin',
  events: 'editor',
  festivalDates: 'editor',
  albums: 'editor',
  media: 'editor',
  mediaTags: 'editor',
  stories: 'editor',
  achievements: 'editor',
  recipes: 'editor',
  archiveItems: 'editor',
  timeCapsules: 'editor',
  quizQuestions: 'editor',
  polls: 'editor',
  wishes: 'editor',
}

type Visible = Partial<Meta> & {
  visibility?: string | undefined
  status?: string | undefined
  publishAt?: string | null | undefined
  uploadedBy?: string | undefined
  authorId?: string | undefined
  generation?: number | undefined
}

/** The one place that decides whether someone may see a document. The Admin SDK skips the rules, so every read goes through here. */
export function canSee(
  viewer: Viewer | null,
  collection: Collection,
  doc: Visible,
  now = new Date(),
): boolean {
  if (doc.deletedAt) return false
  if (collection === 'invites') return hasRole(viewer, 'admin')

  const own =
    viewer !== null &&
    (doc.uploadedBy === viewer.uid ||
      doc.authorId === viewer.uid ||
      (collection === 'members' && doc.id === viewer.memberId))

  if (doc.status !== undefined && !own && !hasRole(viewer, 'editor')) {
    const live =
      doc.status === 'approved' ||
      doc.status === 'published' ||
      (doc.status === 'scheduled' && Boolean(doc.publishAt) && new Date(doc.publishAt as string) <= now)
    if (!live) return false
  }

  switch (doc.visibility) {
    case 'public':
      return viewer !== null || !(collection === 'members' && doc.generation === 3)
    case 'private':
    case 'admin':
      return own || hasRole(viewer, 'admin')
    default:
      return viewer !== null
  }
}
