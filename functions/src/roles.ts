import { getAuth } from 'firebase-admin/auth'
import { FieldValue, getFirestore } from 'firebase-admin/firestore'
import { onDocumentWritten } from 'firebase-functions/firestore'
import { ownerEmails } from './config'

/** Keeps sign-in roles in step with invites, and signs people out when their access changes. */
export const syncRoles = onDocumentWritten('invites/{email}', async ({ data, params }) => {
  const email = params.email.toLowerCase()
  const before = data?.before.data()
  const after = data?.after.data()
  const active = Boolean(after) && !after?.deletedAt && after?.state !== 'revoked'
  const wasActive = Boolean(before) && !before?.deletedAt && before?.state !== 'revoked'

  if (active && !wasActive) {
    await getFirestore().collection('mailQueue').add({
      template: 'invite',
      to: email,
      vars: {},
      status: 'queued',
      createdAt: FieldValue.serverTimestamp(),
    })
  }

  const role = ownerEmails().includes(email) ? 'owner' : active ? after?.role : null
  const memberId = active ? (after?.memberId ?? null) : null
  const user = await getAuth()
    .getUserByEmail(email)
    .catch(() => null)
  if (!user) return
  const claims = user.customClaims ?? {}
  if ((claims.role ?? null) === role && (claims.memberId ?? null) === memberId) return

  await getAuth().setCustomUserClaims(user.uid, role ? { role, memberId } : null)
  // The session cookie still carries the old role, so it has to go.
  await getAuth().revokeRefreshTokens(user.uid)
})
