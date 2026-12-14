import { readFileSync } from 'node:fs'
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestContext,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing'
import { deleteDoc, doc, getDoc, setDoc, updateDoc } from 'firebase/firestore'
import { getBytes, ref, uploadBytes } from 'firebase/storage'
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest'

const VISITORS = ['nobody', 'stranger', 'member', 'editor', 'admin', 'owner'] as const
type Visitor = (typeof VISITORS)[number]
let env: RulesTestEnvironment

const as = (who: Visitor): RulesTestContext => {
  if (who === 'nobody') return env.unauthenticatedContext()
  return env.authenticatedContext(who, who === 'stranger' ? {} : { role: who, memberId: `${who}-person` })
}
const db = (who: Visitor) => as(who).firestore()
const check = (allowed: boolean, work: Promise<unknown>) =>
  allowed ? assertSucceeds(work) : assertFails(work)
const atLeast = (role: Visitor) => VISITORS.slice(VISITORS.indexOf(role))
const live = { deletedAt: null, updatedBy: 'seed' }

const DOCS: Record<string, object> = {
  'members/second': { generation: 2, visibility: 'family' },
  'members/second-public': { generation: 2, visibility: 'public' },
  'members/second-private': { generation: 2, visibility: 'private' },
  'members/child-marked-public': { generation: 3, visibility: 'public' },
  'members/member-person': { generation: 3, visibility: 'private', bio: '', roleLabel: '' },
  'members/trashed': { generation: 2, visibility: 'public', deletedAt: 'x' },
  'relationships/one': {},
  'branches/one': {},
  'invites/a@example.com': { role: 'member' },
  'invites/b@example.com': { role: 'admin' },
  'events/family': { visibility: 'family' },
  'events/public': { visibility: 'public' },
  'events/private': { visibility: 'private' },
  'festivalDates/one': {},
  'albums/one': { visibility: 'family' },
  'achievements/one': { visibility: 'family' },
  'recipes/one': { visibility: 'family' },
  'quizQuestions/one': {},
  'polls/open': { state: 'open' },
  'polls/closed': { state: 'closed' },
  'mediaTags/one_two': { mediaId: 'one', memberId: 'two' },
  'archiveItems/family': { visibility: 'family' },
  'archiveItems/admin': { visibility: 'admin' },
  'media/approved': {
    status: 'approved',
    visibility: 'family',
    uploadedBy: 'x',
    processing: 'ready',
    type: 'image',
  },
  'media/public': {
    status: 'approved',
    visibility: 'public',
    uploadedBy: 'x',
    processing: 'ready',
    type: 'image',
  },
  'media/pending': {
    status: 'pending',
    visibility: 'family',
    uploadedBy: 'x',
    processing: 'waiting',
    type: 'image',
  },
  'media/mine': {
    status: 'pending',
    visibility: 'family',
    uploadedBy: 'member',
    processing: 'waiting',
    type: 'image',
  },
  'stories/published': { status: 'published', visibility: 'family', authorId: 'x' },
  'stories/public': { status: 'published', visibility: 'public', authorId: 'x' },
  'stories/draft': { status: 'draft', visibility: 'family', authorId: 'x' },
  'stories/draft/versions/one': {},
  'wishes/approved': { status: 'approved', authorId: 'x' },
  'wishes/pending': { status: 'pending', authorId: 'x' },
  'timeCapsules/empty': { state: 'empty', visibility: 'family' },
  'timeCapsules/sealed': { state: 'sealed', visibility: 'family' },
  'capsuleSecrets/sealed': { body: 'secret' },
  'settings/site': {},
  'settings/emails': {},
  'removalRequests/one': {},
  'auditLog/one': {},
  'trash/one': {},
  'mailQueue/one': {},
  'backupJobs/one': {},
  'sessions/one': {},
  'pollVotes/polls_x': { uid: 'x' },
  'rsvps/one': {},
}

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-adepu',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
    storage: { rules: readFileSync('storage.rules', 'utf8') },
  })
})
beforeEach(() =>
  env.withSecurityRulesDisabled(async (admin) => {
    for (const [path, data] of Object.entries(DOCS))
      await setDoc(doc(admin.firestore(), path), { ...live, ...data })
  }),
)
afterAll(() => env?.cleanup())

/** The lowest role that may read each document. `null` means nobody, whatever their role. */
const READ: [string, Visitor | null][] = [
  ['members/second', 'member'],
  ['members/second-public', 'nobody'],
  ['members/second-private', 'admin'],
  ['members/child-marked-public', 'member'],
  ['members/trashed', null],
  ['relationships/one', 'member'],
  ['branches/one', 'member'],
  ['invites/a@example.com', 'admin'],
  ['events/family', 'member'],
  ['events/public', 'nobody'],
  ['events/private', 'admin'],
  ['festivalDates/one', 'member'],
  ['albums/one', 'member'],
  ['achievements/one', 'member'],
  ['recipes/one', 'member'],
  ['quizQuestions/one', 'member'],
  ['polls/open', 'member'],
  ['mediaTags/one_two', 'member'],
  ['archiveItems/family', 'member'],
  ['archiveItems/admin', 'admin'],
  ['media/approved', 'member'],
  ['media/public', 'nobody'],
  ['media/pending', 'editor'],
  ['stories/published', 'member'],
  ['stories/public', 'nobody'],
  ['stories/draft', 'editor'],
  ['stories/draft/versions/one', 'editor'],
  ['wishes/approved', 'member'],
  ['wishes/pending', 'editor'],
  ['timeCapsules/sealed', 'member'],
  ['capsuleSecrets/sealed', null],
  ['settings/site', 'member'],
  ['settings/emails', 'admin'],
  ['removalRequests/one', 'admin'],
  ['auditLog/one', 'admin'],
  ['trash/one', 'admin'],
  ['mailQueue/one', null],
  ['backupJobs/one', null],
  ['sessions/one', null],
  ['pollVotes/polls_x', null],
  ['rsvps/one', 'member'],
]
describe.each(READ)('reading %s', (path, lowest) => {
  it(lowest ? `is open from ${lowest} up` : 'is closed to everyone', async () => {
    const allowed = lowest ? atLeast(lowest) : []
    for (const who of VISITORS) await check(allowed.includes(who), getDoc(doc(db(who), path)))
  })
})

const WRITE: [string, Visitor | null][] = [
  ['members/second', 'admin'],
  ['relationships/one', 'admin'],
  ['branches/one', 'admin'],
  ['invites/a@example.com', 'admin'],
  ['invites/b@example.com', 'owner'],
  ['events/family', 'editor'],
  ['festivalDates/one', 'editor'],
  ['albums/one', 'editor'],
  ['achievements/one', 'editor'],
  ['recipes/one', 'editor'],
  ['quizQuestions/one', 'editor'],
  ['polls/open', 'editor'],
  ['mediaTags/one_two', 'editor'],
  ['archiveItems/family', 'editor'],
  ['archiveItems/admin', 'admin'],
  ['media/approved', 'editor'],
  ['stories/draft', 'editor'],
  ['wishes/pending', 'editor'],
  ['timeCapsules/empty', 'editor'],
  ['timeCapsules/sealed', null],
  ['capsuleSecrets/sealed', null],
  ['settings/site', 'admin'],
  ['removalRequests/one', 'admin'],
  ['auditLog/one', null],
  ['trash/one', null],
  ['mailQueue/one', null],
  ['backupJobs/one', null],
  ['sessions/one', null],
]
describe.each(WRITE)('changing %s', (path, lowest) => {
  it(lowest ? `is open from ${lowest} up` : 'is closed to everyone', async () => {
    const allowed = lowest ? atLeast(lowest) : []
    for (const who of VISITORS) {
      await check(allowed.includes(who), updateDoc(doc(db(who), path), { note: who, updatedBy: who }))
    }
  })
  it('cannot be signed with someone else’s name', async () => {
    for (const who of VISITORS)
      await assertFails(updateDoc(doc(db(who), path), { updatedBy: 'x', note: 'y' }))
  })
  it('never deletes for good', async () => {
    for (const who of VISITORS) await assertFails(deleteDoc(doc(db(who), path)))
  })
})

describe('members', () => {
  it('edit their own page, but not their role or name', async () => {
    const own = doc(db('member'), 'members/member-person')
    await assertSucceeds(getDoc(own))
    await assertSucceeds(updateDoc(own, { bio: 'Hello', updatedBy: 'member' }))
    await assertFails(updateDoc(own, { roleLabel: 'Boss', updatedBy: 'member' }))
    await assertFails(updateDoc(own, { visibility: 'public', updatedBy: 'member' }))
  })
  it('cannot be made public by anyone in the third generation', async () => {
    const child = { ...live, updatedBy: 'owner', generation: 3, visibility: 'public' }
    await assertFails(setDoc(doc(db('owner'), 'members/new'), child))
    await assertSucceeds(setDoc(doc(db('owner'), 'members/new'), { ...child, visibility: 'family' }))
  })
})

describe('roles', () => {
  it('only an owner makes admins, and nobody makes owners', async () => {
    const invite = (who: Visitor, role: string) =>
      setDoc(doc(db(who), 'invites/new@example.com'), { ...live, updatedBy: who, role })
    await assertFails(invite('admin', 'admin'))
    await assertFails(invite('owner', 'owner'))
    await assertFails(invite('editor', 'member'))
    await assertSucceeds(invite('owner', 'admin'))
  })
  it('an admin cannot promote an existing invite', async () => {
    await assertFails(
      updateDoc(doc(db('admin'), 'invites/a@example.com'), { role: 'admin', updatedBy: 'admin' }),
    )
  })
})

describe('votes', () => {
  const vote = (who: Visitor, id: string, data: object) => setDoc(doc(db(who), `pollVotes/${id}`), data)
  it('are one per person, in open polls only, and final', async () => {
    const mine = { uid: 'member', pollId: 'open', option: 0 }
    await assertFails(vote('member', 'open_editor', mine))
    await assertFails(vote('member', 'closed_member', { ...mine, pollId: 'closed' }))
    await assertFails(vote('stranger', 'open_stranger', { ...mine, uid: 'stranger' }))
    await assertSucceeds(vote('member', 'open_member', mine))
    await assertFails(vote('member', 'open_member', { ...mine, option: 1 }))
  })
})

describe('things members send in', () => {
  it('always wait for approval', async () => {
    const story = {
      ...live,
      updatedBy: 'member',
      authorId: 'member',
      visibility: 'family',
      status: 'pending',
    }
    const target = (id: string) => doc(db('member'), `stories/${id}`)
    await assertFails(setDoc(target('a'), { ...story, status: 'published' }))
    await assertFails(setDoc(target('b'), { ...story, visibility: 'public' }))
    await assertFails(setDoc(target('c'), { ...story, authorId: 'someone' }))
    await assertSucceeds(setDoc(target('d'), story))
  })
})

describe('files', () => {
  const photo = new Uint8Array([1, 2, 3])
  const put = (who: Visitor, path: string, contentType = 'image/jpeg') =>
    uploadBytes(ref(as(who).storage(), path), photo, { contentType })

  it('go only into your own folder, for your own media document, as the right kind', async () => {
    await assertFails(put('member', 'originals/editor/mine'))
    await assertFails(put('member', 'originals/member/pending'))
    await assertFails(put('member', 'originals/member/mine', 'text/html'))
    await assertFails(put('stranger', 'originals/stranger/mine'))
    await assertSucceeds(put('member', 'originals/member/mine'))
  })
  it('cannot be read back as originals, or written as finished sizes', async () => {
    for (const who of VISITORS) {
      await assertFails(getBytes(ref(as(who).storage(), 'originals/member/mine')))
      await assertFails(put(who, 'media/approved/480.webp', 'image/webp'))
    }
  })
  it('follow the visibility of their media document', async () => {
    await env.withSecurityRulesDisabled(async (admin) => {
      for (const id of ['approved', 'public', 'pending']) {
        await uploadBytes(ref(admin.storage(), `media/${id}/480.webp`), photo, { contentType: 'image/webp' })
      }
    })
    const read = (who: Visitor, id: string) => getBytes(ref(as(who).storage(), `media/${id}/480.webp`))
    await assertSucceeds(read('nobody', 'public'))
    await assertFails(read('nobody', 'approved'))
    await assertFails(read('stranger', 'approved'))
    await assertSucceeds(read('member', 'approved'))
    await assertFails(read('member', 'pending'))
  })
})
