import firestore from '@google-cloud/firestore'
import { FieldValue, getFirestore, Timestamp } from 'firebase-admin/firestore'
import { getStorage } from 'firebase-admin/storage'
import { logger } from 'firebase-functions'
import { onDocumentCreated } from 'firebase-functions/firestore'
import { onSchedule } from 'firebase-functions/scheduler'
import { TIME_ZONE } from '../../src/shared/dates'
import { BACKUP_BUCKET, isEmulator } from './config'

const KEEP_MS = 30 * 24 * 60 * 60 * 1000

/** Does the export or import that a backupJobs document asks for. */
export const runBackupJob = onDocumentCreated(
  { document: 'backupJobs/{id}', timeoutSeconds: 540 },
  async ({ data: job }) => {
    if (!job) return
    const settle = (status: string, extra: object = {}) =>
      job.ref.update({ status, ...extra, settledAt: FieldValue.serverTimestamp() })
    if (isEmulator) return void (await settle('skipped', { error: 'Backups need the real project' }))

    try {
      const admin = new firestore.v1.FirestoreAdminClient()
      const name = admin.databasePath(await admin.getProjectId(), '(default)')
      if (job.get('kind') === 'restore') {
        const inputUriPrefix = `gs://${BACKUP_BUCKET.value()}/${job.get('path')}`
        const [operation] = await admin.importDocuments({ name, inputUriPrefix })
        await operation.promise()
        await settle('done')
        return
      }
      const path = new Date().toISOString().slice(0, 19).replaceAll(':', '-')
      const [operation] = await admin.exportDocuments({
        name,
        outputUriPrefix: `gs://${BACKUP_BUCKET.value()}/${path}`,
      })
      await operation.promise()
      await settle('done', { path })
    } catch (error) {
      logger.error('Backup job failed', { id: job.id, error })
      await settle('failed', { error: error instanceof Error ? error.message : 'Unknown error' })
    }
  },
)

async function dropOldBackups() {
  const db = getFirestore()
  const old = Timestamp.fromMillis(Date.now() - KEEP_MS)
  const jobs = await db.collection('backupJobs').where('createdAt', '<', old).get()
  for (const job of jobs.docs) {
    const path: unknown = job.get('path')
    if (job.get('kind') === 'backup' && typeof path === 'string' && path) {
      await getStorage()
        .bucket(BACKUP_BUCKET.value())
        .deleteFiles({ prefix: `${path}/` })
    }
    await job.ref.delete()
  }
}

/** The trash keeps things for 30 days. After that the document and its files are gone for good. */
async function emptyOldTrash() {
  const db = getFirestore()
  const old = await db
    .collection('trash')
    .where('deletedAt', '<', Timestamp.fromMillis(Date.now() - KEEP_MS))
    .get()
  for (const entry of old.docs) {
    const { collection, docId } = entry.data() as { collection: string; docId: string }
    const ref = db.collection(collection).doc(docId)
    const doc = await ref.get()
    if (doc.get('deletedAt')) {
      if (collection === 'media') {
        const bucket = getStorage().bucket()
        await bucket.deleteFiles({ prefix: `media/${docId}/` })
        const original: unknown = doc.get('path')
        if (typeof original === 'string' && original)
          await bucket.file(original).delete({ ignoreNotFound: true })
      }
      if (collection === 'timeCapsules') await db.collection('capsuleSecrets').doc(docId).delete()
      await db.recursiveDelete(ref)
    }
    await entry.ref.delete()
  }
}

async function measureStorage() {
  let bytes = 0
  for await (const file of getStorage().bucket().getFilesStream()) bytes += Number(file.metadata.size ?? 0)
  await getFirestore().collection('settings').doc('storage').set({ bytes, updatedBy: 'system' })
}

export const nightlyBackup = onSchedule(
  { schedule: '30 2 * * *', timeZone: TIME_ZONE, timeoutSeconds: 540 },
  async () => {
    await getFirestore()
      .collection('backupJobs')
      .add({ kind: 'backup', path: '', status: 'queued', createdAt: FieldValue.serverTimestamp() })
    // Each chore stands alone, so one failure does not stop the rest.
    const results = await Promise.allSettled([dropOldBackups(), emptyOldTrash(), measureStorage()])
    for (const result of results)
      if (result.status === 'rejected') logger.error('Nightly chore failed', result.reason)
  },
)
