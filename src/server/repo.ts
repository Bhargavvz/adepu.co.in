import { type DocumentData, type DocumentSnapshot, FieldValue, Timestamp } from 'firebase-admin/firestore'
import { Family } from '@/shared/kinship'
import { canSee } from '@/shared/permissions'
import type { Viewer } from '@/shared/roles'
import { type Collection, type Doc, type SiteSettings, siteSettings } from '@/shared/schemas'
import { db } from './firebase'

// The Admin SDK skips the security rules, so pages must read through list() and find(), which apply canSee().

function plain(value: unknown): unknown {
  if (value instanceof Timestamp) return value.toDate().toISOString()
  if (Array.isArray(value)) return value.map(plain)
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, plain(inner)]))
  }
  return value
}

export const toDoc = <T>(snapshot: DocumentSnapshot<DocumentData>): T =>
  ({ ...(plain(snapshot.data() ?? {}) as object), id: snapshot.id }) as T

/** Everything that is not in the trash, without a visibility check. Server code only. */
export async function listAll<C extends Collection>(collection: C): Promise<Doc<C>[]> {
  const snapshot = await db.collection(collection).where('deletedAt', '==', null).get()
  return snapshot.docs.map((doc) => toDoc<Doc<C>>(doc))
}

export async function list<C extends Collection>(viewer: Viewer | null, collection: C): Promise<Doc<C>[]> {
  return (await listAll(collection)).filter((doc) => canSee(viewer, collection, doc))
}

export async function find<C extends Collection>(
  viewer: Viewer | null,
  collection: C,
  id: string,
): Promise<Doc<C> | null> {
  const snapshot = await db.collection(collection).doc(id).get()
  if (!snapshot.exists) return null
  const doc = toDoc<Doc<C>>(snapshot)
  return canSee(viewer, collection, doc) ? doc : null
}

export async function findBySlug<C extends 'members' | 'branches' | 'albums' | 'stories' | 'recipes'>(
  viewer: Viewer | null,
  collection: C,
  slug: string,
): Promise<Doc<C> | null> {
  const snapshot = await db
    .collection(collection)
    .where('slug', '==', slug)
    .where('deletedAt', '==', null)
    .limit(1)
    .get()
  const doc = snapshot.docs[0] && toDoc<Doc<C>>(snapshot.docs[0])
  return doc && canSee(viewer, collection, doc) ? doc : null
}

export const byOrder = <T extends { order: number }>(a: T, b: T) => a.order - b.order

export async function loadFamily(viewer: Viewer | null) {
  const [members, relationships, branches] = await Promise.all([
    list(viewer, 'members'),
    list(viewer, 'relationships'),
    list(viewer, 'branches'),
  ])
  members.sort(byOrder)
  branches.sort(byOrder)
  return {
    members,
    relationships,
    branches,
    family: new Family(members, relationships),
    byId: new Map(members.map((member) => [member.id, member])),
    colorOf: new Map(branches.map((branch) => [branch.id, branch.color])),
  }
}

let cached: { value: SiteSettings; until: number } | null = null

export async function getSettings(): Promise<SiteSettings> {
  if (cached && cached.until > Date.now()) return cached.value
  const snapshot = await db.collection('settings').doc('site').get()
  const parsed = siteSettings.safeParse(snapshot.data() ?? {})
  const value = parsed.success ? parsed.data : siteSettings.parse({})
  cached = { value, until: Date.now() + 30_000 }
  return value
}
export const forgetSettings = () => {
  cached = null
}

export const stamp = (uid: string) => ({ updatedAt: FieldValue.serverTimestamp(), updatedBy: uid })
export const birth = (uid: string) => ({
  ...stamp(uid),
  createdAt: FieldValue.serverTimestamp(),
  deletedAt: null,
})
