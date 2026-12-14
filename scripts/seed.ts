import { cert, initializeApp } from 'firebase-admin/app'
import { FieldValue, getFirestore } from 'firebase-admin/firestore'
import { type Collection, schemas } from '../src/shared/schemas'
import { seed } from '../src/shared/seed-data'

// pnpm seed                          fills the local emulator
// pnpm seed -- --live <project-id>   fills the real project
// Existing documents are never touched, so running it twice is safe.

const live = process.argv[process.argv.indexOf('--live') + 1]
const projectId = process.argv.includes('--live') ? live : 'demo-adepu'

if (process.argv.includes('--live')) {
  const account = JSON.parse(
    Buffer.from(process.env.FIREBASE_SERVICE_ACCOUNT ?? '', 'base64').toString('utf8'),
  )
  if (!projectId || account.project_id !== projectId) {
    throw new Error('Name the project after --live. It must match FIREBASE_SERVICE_ACCOUNT.')
  }
  initializeApp({ credential: cert(account), projectId })
} else {
  process.env.FIRESTORE_EMULATOR_HOST ??= '127.0.0.1:8080'
  initializeApp({ projectId: 'demo-adepu' })
}

const db = getFirestore()
let created = 0
let kept = 0

for (const [collection, docs] of Object.entries(seed) as [Collection, Record<string, unknown>][]) {
  for (const [id, input] of Object.entries(docs)) {
    const ref = db.collection(collection).doc(id)
    if ((await ref.get()).exists) {
      kept++
      continue
    }
    await ref.create({
      ...schemas[collection].parse(input),
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      updatedBy: 'seed',
      deletedAt: null,
    })
    created++
  }
}

console.log(`${projectId}: ${created} documents created, ${kept} already there.`)
