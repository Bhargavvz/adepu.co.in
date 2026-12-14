import { type DocumentData, getFirestore, Timestamp } from 'firebase-admin/firestore'
import { onDocumentWritten } from 'firebase-functions/firestore'
import type { AuditEntry } from '../../src/shared/audit'

/** Left out: the log itself, machinery, and two things that must stay secret, capsule texts and votes. */
const SKIP = new Set(['auditLog', 'trash', 'sessions', 'mailQueue', 'capsuleSecrets', 'pollVotes'])
const NOISE = new Set(['updatedAt', 'updatedBy', 'createdAt', 'lastSignInAt'])
const LIMIT = 4000

const readable = (value: unknown): unknown => {
  if (value instanceof Timestamp) return value.toDate().toISOString()
  const text = JSON.stringify(value) ?? 'null'
  return text.length > LIMIT ? `${text.slice(0, LIMIT)}…` : (value ?? null)
}

const pick = (data: DocumentData | undefined, keys: string[]) =>
  data ? Object.fromEntries(keys.filter((key) => key in data).map((key) => [key, readable(data[key])])) : null

/** Records who changed what, with the values before and after. */
export const auditTrail = onDocumentWritten('{collection}/{docId}', async ({ id, time, data, params }) => {
  if (SKIP.has(params.collection)) return
  const before = data?.before.data()
  const after = data?.after.data()
  const keys = [...new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})])].filter(
    (key) =>
      !NOISE.has(key) && JSON.stringify(readable(before?.[key])) !== JSON.stringify(readable(after?.[key])),
  )
  if (keys.length === 0) return

  const change: AuditEntry['change'] = !before
    ? 'create'
    : !after || (!before.deletedAt && after.deletedAt)
      ? 'delete'
      : before.deletedAt && !after.deletedAt
        ? 'restore'
        : 'update'
  const doc = after ?? before ?? {}
  // The event id makes a repeated delivery overwrite itself instead of adding a second line.
  await getFirestore()
    .collection('auditLog')
    .doc(id)
    .set({
      at: Timestamp.fromDate(new Date(time)),
      by: after?.updatedBy ?? 'system',
      collection: params.collection,
      docId: params.docId,
      change,
      title: String(doc.fullName ?? doc.title ?? doc.name ?? doc.question ?? doc.email ?? params.docId),
      before: pick(before, keys),
      after: pick(after, keys),
    })
})
