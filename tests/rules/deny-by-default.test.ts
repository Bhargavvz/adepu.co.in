import { readFileSync } from 'node:fs'
import {
  assertFails,
  initializeTestEnvironment,
  type RulesTestContext,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing'
import { doc, getDoc, setDoc } from 'firebase/firestore'
import { getBytes, ref, uploadString } from 'firebase/storage'
import { afterAll, beforeAll, describe, it } from 'vitest'

let env: RulesTestEnvironment

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-adepu',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
    storage: { rules: readFileSync('storage.rules', 'utf8') },
  })
  // Real data behind the rules, so a refused read is the rules and not a missing file.
  await env.withSecurityRulesDisabled(async (admin) => {
    await setDoc(doc(admin.firestore(), 'anything/one'), { a: 1 })
    await uploadString(ref(admin.storage(), 'anything/one.txt'), 'a')
  })
})

afterAll(() => env?.cleanup())

const visitors: [string, () => RulesTestContext][] = [
  ['a signed-out visitor', () => env.unauthenticatedContext()],
  ['a signed-in stranger', () => env.authenticatedContext('stranger')],
  ['an owner', () => env.authenticatedContext('owner', { role: 'owner' })],
]

describe.each(visitors)('unlisted paths are closed to %s', (_name, context) => {
  it('in Firestore', async () => {
    const target = doc(context().firestore(), 'anything/one')
    await assertFails(getDoc(target))
    await assertFails(setDoc(target, { a: 2 }))
  })

  it('in Storage', async () => {
    const target = ref(context().storage(), 'anything/one.txt')
    await assertFails(getBytes(target))
    await assertFails(uploadString(target, 'b'))
  })
})
