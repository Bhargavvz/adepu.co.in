import { createHash } from 'node:crypto'
import { FieldValue, getFirestore } from 'firebase-admin/firestore'
import { onSchedule } from 'firebase-functions/scheduler'
import { addDays, inYear, TIME_ZONE, today } from '../../src/shared/dates'
import type { Doc } from '../../src/shared/schemas'
import { ownerEmails } from './config'

/** Birthday and anniversary emails for today and tomorrow, sent to everyone who has an invite. */
export const dailyReminders = onSchedule({ schedule: '0 7 * * *', timeZone: TIME_ZONE }, async () => {
  const db = getFirestore()
  const live = async <T>(name: string) =>
    (await db.collection(name).where('deletedAt', '==', null).get()).docs.map(
      (doc) => ({ ...doc.data(), id: doc.id }) as T,
    )

  const [members, events, invites] = await Promise.all([
    live<Doc<'members'>>('members'),
    live<Doc<'events'>>('events'),
    live<Doc<'invites'>>('invites'),
  ])
  const recipients = new Set([
    ...ownerEmails(),
    ...invites.filter((i) => i.state !== 'revoked').map((i) => i.email),
  ])
  const now = today()
  const queue = db.collection('mailQueue')

  for (const [date, day] of [
    [now, 'today'],
    [addDays(now, 1), 'tomorrow'],
  ] as const) {
    const falls = (value: string) => inYear(value, Number(date.slice(0, 4))) === date
    const occasions = [
      // Someone who hid their page has hidden their birthday too.
      ...members
        .filter((m) => m.birthDate && !m.deathDate && m.visibility !== 'private' && falls(m.birthDate))
        .map((m) => ({ id: m.id, template: 'birthday', vars: { name: m.displayName, day } })),
      ...events
        .filter((e) => e.type === 'anniversary' && e.visibility !== 'private')
        .filter((e) => (e.recursYearly || e.date.startsWith('--') ? falls(e.date) : e.date === date))
        .map((e) => ({ id: e.id, template: 'anniversary', vars: { title: e.title, day } })),
    ]
    for (const { id, template, vars } of occasions) {
      for (const to of recipients) {
        // A fixed id means a repeated run cannot send the same reminder twice.
        const key = createHash('sha256')
          .update([template, id, date, day, to].join('|'))
          .digest('hex')
          .slice(0, 32)
        await queue
          .doc(key)
          .create({ template, to, vars, status: 'queued', createdAt: FieldValue.serverTimestamp() })
          .catch((error: { code?: number }) => {
            const ALREADY_EXISTS = 6
            if (error.code !== ALREADY_EXISTS) throw error
          })
      }
    }
  }
})
