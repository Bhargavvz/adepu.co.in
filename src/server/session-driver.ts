import { db } from './firebase'

// Vercel has no built-in session storage, so short-lived server sessions live in Firestore.
// A TTL policy on expiresAt (firestore.indexes.json) clears old ones.
const HOUR = 3_600_000
const ref = (key: string) => db.collection('sessions').doc(encodeURIComponent(key))

const driver = () => ({
  async getItem(key: string) {
    const snapshot = await ref(key).get()
    const expires = snapshot.get('expiresAt')?.toMillis() ?? 0
    return expires > Date.now() ? snapshot.get('value') : null
  },
  async setItem(key: string, value: unknown) {
    await ref(key).set({ value, expiresAt: new Date(Date.now() + HOUR) })
  },
  async removeItem(key: string) {
    await ref(key).delete()
  },
})

export default driver
