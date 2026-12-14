import { FieldValue, getFirestore } from 'firebase-admin/firestore'
import { onSchedule } from 'firebase-functions/scheduler'
import { TIME_ZONE, today } from '../../src/shared/dates'

/** Opens capsules whose year has come. It looks every night, so one missed run cannot cost a whole year. */
export const unsealCapsules = onSchedule({ schedule: '5 0 * * *', timeZone: TIME_ZONE }, async () => {
  const db = getFirestore()
  const year = Number(today().slice(0, 4))
  const due = await db.collection('capsuleSecrets').where('unlockYear', '<=', year).get()
  for (const secret of due.docs) {
    await db.runTransaction(async (tx) => {
      const capsule = db.collection('timeCapsules').doc(secret.id)
      const [fresh, current] = [await tx.get(secret.ref), await tx.get(capsule)]
      if (!fresh.exists || !current.exists) return
      tx.update(capsule, {
        body: fresh.get('body'),
        state: 'open',
        updatedAt: FieldValue.serverTimestamp(),
        updatedBy: 'system',
      })
      tx.delete(secret.ref)
    })
  }
})
