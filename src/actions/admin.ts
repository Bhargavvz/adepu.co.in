import { ActionError, defineAction } from 'astro:actions'
import { FieldValue } from 'firebase-admin/firestore'
import { z } from 'zod'
import { upcoming } from '@/server/calendar'
import { auth, bucket, db } from '@/server/firebase'
import { birth, forgetSettings, getSettings, list, listAll, stamp, toDoc } from '@/server/repo'
import type { AuditEntry } from '@/shared/audit'
import { Family } from '@/shared/kinship'
import { canSee, WRITE_ROLE } from '@/shared/permissions'
import { hasRole, type Viewer } from '@/shared/roles'
import {
  COLLECTIONS,
  type Collection,
  type Doc,
  EMAIL_TEMPLATES,
  emailSettings,
  type Meta,
  schemas,
  siteSettings,
} from '@/shared/schemas'
import { gone, invalid, need, needRecent } from './guard'

const collection = z.enum(COLLECTIONS)
const id = z.string().regex(/^[^/]{1,300}$/)
type Loose = Meta & Record<string, unknown>

/** Fields the server sets itself. Values sent by the browser are ignored. */
const SERVER_FIELDS: Partial<Record<Collection, string[]>> = {
  members: ['achievementsCount'],
  media: [
    'type',
    'path',
    'variants',
    'processing',
    'blurhash',
    'w',
    'h',
    'uploadedBy',
    'status',
    'reviewNote',
  ],
  stories: ['authorId', 'reviewNote'],
  wishes: ['authorId', 'authorName', 'status', 'reviewNote'],
  timeCapsules: ['state', 'sealedBy', 'sealedAt', 'body'],
  invites: ['state', 'lastSignInAt'],
}

/** Collections whose id follows from their content, which keeps entries from repeating. */
const NATURAL_ID: Partial<Record<Collection, (data: Record<string, unknown>) => string>> = {
  relationships: (d) => `${d.from}_${d.type}_${d.to}`,
  mediaTags: (d) => `${d.mediaId}_${d.memberId}`,
  festivalDates: (d) => `${d.festival}_${d.year}`,
  invites: (d) => String(d.email),
}

const trashRef = (name: Collection, docId: string) => db.collection('trash').doc(`${name}__${docId}`)
const titleOf = (doc: Record<string, unknown>) =>
  String(
    doc.fullName ??
      doc.title ??
      doc.name ??
      doc.question ??
      doc.email ??
      (doc.caption || doc.message || doc.id),
  )

async function checkLinks(name: Collection, docId: string | undefined, data: Record<string, unknown>) {
  if (typeof data.slug === 'string') {
    const same = await db.collection(name).where('slug', '==', data.slug).where('deletedAt', '==', null).get()
    if (same.docs.some((doc) => doc.id !== docId)) throw invalid(`slug: "${data.slug}" is already taken.`)
  }
  if (name === 'relationships') {
    const [members, links] = await Promise.all([listAll('members'), listAll('relationships')])
    const others = links.filter((link) => link.id !== docId)
    const problem = new Family(members, others).problemWith(data as unknown as Doc<'relationships'>)
    if (problem) throw invalid(problem)
  }
  // A photo showing one of the grandchildren is never public.
  if (name === 'media' && data.visibility === 'public' && docId) {
    const [tags, members] = await Promise.all([listAll('mediaTags'), listAll('members')])
    const grandchildren = new Set(members.filter((m) => m.generation === 3).map((m) => m.id))
    if (tags.some((tag) => tag.mediaId === docId && grandchildren.has(tag.memberId))) {
      throw invalid('visibility: A photo with one of the grandchildren in it cannot be public.')
    }
  }
  if (name === 'mediaTags') {
    const member = await db.collection('members').doc(String(data.memberId)).get()
    const media = db.collection('media').doc(String(data.mediaId))
    if (member.get('generation') === 3 && (await media.get()).get('visibility') === 'public') {
      await media.update({ visibility: 'family' })
    }
  }
}

function checkRoleChange(viewer: Viewer, before: unknown, after: unknown) {
  if (before === after) return
  if ((before === 'admin' || after === 'admin') && !hasRole(viewer, 'owner')) {
    throw new ActionError({ code: 'FORBIDDEN', message: 'Only an owner can add or change admins.' })
  }
  needRecent(viewer)
}

async function keepVersion(docId: string, before: Record<string, unknown>, viewer: Viewer) {
  const versions = db.collection('stories').doc(docId).collection('versions')
  const last = await versions.orderBy('savedAt', 'desc').limit(1).get()
  const lastAt = last.docs[0]?.get('savedAt')?.toMillis() ?? 0
  // Autosave fires every few seconds. One version every five minutes is enough to go back to.
  if (Date.now() - lastAt < 5 * 60_000) return
  await versions.add({
    title: before.title ?? '',
    body: before.body ?? null,
    savedAt: FieldValue.serverTimestamp(),
    savedBy: viewer.uid,
  })
}

async function countAchievements(memberId: unknown) {
  if (typeof memberId !== 'string') return
  const ref = db.collection('members').doc(memberId)
  const achievements = (await listAll('achievements')).filter((a) => a.memberId === memberId)
  if ((await ref.get()).exists) await ref.update({ achievementsCount: achievements.length })
}

export const admin = {
  list: defineAction({
    input: z.object({ collection }),
    handler: async ({ collection: name }, context) => {
      const viewer = need(context, name === 'invites' ? 'admin' : 'editor')
      return (await list(viewer, name)) as unknown as Loose[]
    },
  }),

  save: defineAction({
    input: z.object({ collection, id: id.optional(), data: z.record(z.string(), z.unknown()) }),
    handler: async ({ collection: name, id: givenId, data }, context) => {
      const viewer = need(context, WRITE_ROLE[name])
      const existing = givenId ? await db.collection(name).doc(givenId).get() : null
      if (givenId && (!existing?.exists || existing.get('deletedAt'))) throw gone()
      const before = existing ? toDoc<Loose>(existing) : null
      // Hidden items stay hidden here too: an editor cannot change what only admins may see.
      if (before && !canSee(viewer, name, before)) throw gone()

      const incoming = { ...data }
      for (const field of SERVER_FIELDS[name] ?? []) delete incoming[field]
      const parsed = schemas[name].safeParse({
        ...before,
        ...incoming,
        ...(!before && name === 'stories' && { authorId: viewer.uid }),
      })
      if (!parsed.success) {
        const issue = parsed.error.issues[0]
        throw invalid(`${issue?.path.join('.') || 'form'}: ${issue?.message ?? 'Check this form.'}`)
      }
      const clean = parsed.data as Record<string, unknown>

      if (name === 'invites') checkRoleChange(viewer, before?.role ?? null, clean.role)
      if (name === 'timeCapsules' && before && before.state !== 'empty') {
        throw invalid('A sealed capsule cannot be changed.')
      }
      await checkLinks(name, givenId, clean)

      const docs = db.collection(name)
      const naturalId = NATURAL_ID[name]?.(clean)
      if (givenId && naturalId && naturalId !== givenId) {
        throw invalid('This would become a different entry. Delete it and add a new one.')
      }
      const docId = givenId ?? naturalId ?? docs.doc().id

      if (before) {
        if (name === 'stories' && JSON.stringify(before.body) !== JSON.stringify(clean.body)) {
          await keepVersion(docId, before, viewer)
        }
        await docs.doc(docId).update({ ...clean, ...stamp(viewer.uid) })
      } else {
        const old = naturalId ? await docs.doc(docId).get() : null
        if (old?.exists && !old.get('deletedAt')) throw invalid('This entry already exists.')
        await docs.doc(docId).set({ ...clean, ...birth(viewer.uid) })
        if (old?.exists) await trashRef(name, docId).delete()
      }

      if (name === 'achievements') {
        await countAchievements(clean.memberId)
        if (before && before.memberId !== clean.memberId) await countAchievements(before.memberId)
      }
      return { id: docId }
    },
  }),

  remove: defineAction({
    input: z.object({ collection, ids: z.array(id).min(1).max(200) }),
    handler: async ({ collection: name, ids }, context) => {
      const viewer = need(context, WRITE_ROLE[name])
      if (name === 'members') needRecent(viewer)
      for (const docId of ids) {
        const ref = db.collection(name).doc(docId)
        const snapshot = await ref.get()
        if (!snapshot.exists) continue
        const doc = toDoc<Loose>(snapshot)
        if (!canSee(viewer, name, doc)) continue
        if (name === 'invites') checkRoleChange(viewer, doc.role, null)
        const batch = db.batch()
        batch.update(ref, { deletedAt: FieldValue.serverTimestamp(), ...stamp(viewer.uid) })
        batch.set(trashRef(name, docId), {
          collection: name,
          docId,
          title: titleOf(doc),
          deletedAt: FieldValue.serverTimestamp(),
          deletedBy: viewer.uid,
        })
        await batch.commit()
        if (name === 'achievements') await countAchievements(doc.memberId)
      }
      return { ok: true }
    },
  }),

  restore: defineAction({
    input: z.object({ collection, ids: z.array(id).min(1).max(200) }),
    handler: async ({ collection: name, ids }, context) => {
      const viewer = need(context, WRITE_ROLE[name])
      for (const docId of ids) {
        const ref = db.collection(name).doc(docId)
        const snapshot = await ref.get()
        if (!snapshot.exists) throw gone()
        if (name === 'invites') checkRoleChange(viewer, null, snapshot.get('role'))
        const batch = db.batch()
        batch.update(ref, { deletedAt: null, ...stamp(viewer.uid) })
        batch.delete(trashRef(name, docId))
        await batch.commit()
        if (name === 'achievements') await countAchievements(snapshot.get('memberId'))
      }
      return { ok: true }
    },
  }),

  reorder: defineAction({
    input: z.object({
      collection: z.enum([
        'members',
        'branches',
        'albums',
        'media',
        'archiveItems',
        'quizQuestions',
        'polls',
      ]),
      ids: z.array(id).min(1).max(400),
    }),
    handler: async ({ collection: name, ids }, context) => {
      const viewer = need(context, WRITE_ROLE[name])
      const batch = db.batch()
      ids.forEach((docId, order) => {
        batch.update(db.collection(name).doc(docId), { order, ...stamp(viewer.uid) })
      })
      await batch.commit()
      return { ok: true }
    },
  }),

  review: defineAction({
    input: z.object({
      collection: z.enum(['media', 'stories', 'wishes']),
      ids: z.array(id).min(1).max(200),
      approve: z.boolean(),
      note: z.string().trim().max(500).default(''),
    }),
    handler: async ({ collection: name, ids, approve, note }, context) => {
      const viewer = need(context, 'editor')
      const status =
        name === 'stories' ? (approve ? 'published' : 'draft') : approve ? 'approved' : 'rejected'
      for (const docId of ids) {
        const ref = db.collection(name).doc(docId)
        const snapshot = await ref.get()
        if (!snapshot.exists || snapshot.get('status') !== 'pending') continue
        await ref.update({ status, reviewNote: note, ...stamp(viewer.uid) })
        await db.collection('mailQueue').add({
          template: 'review',
          toUid: snapshot.get('uploadedBy') ?? snapshot.get('authorId'),
          vars: {
            title: titleOf(toDoc(snapshot)),
            result: approve ? 'approved' : 'not approved this time',
            note,
          },
          status: 'queued',
          ...birth(viewer.uid),
        })
      }
      return { ok: true }
    },
  }),

  versions: defineAction({
    input: z.object({ storyId: id }),
    handler: async ({ storyId }, context) => {
      need(context, 'editor')
      const versions = await db
        .collection('stories')
        .doc(storyId)
        .collection('versions')
        .orderBy('savedAt', 'desc')
        .limit(30)
        .get()
      return versions.docs.map((doc) =>
        toDoc<{ id: string; title: string; body: Record<string, unknown> | null; savedAt: string }>(doc),
      )
    },
  }),

  sealCapsule: defineAction({
    input: z.object({ id, message: z.string().trim().min(1).max(20_000) }),
    handler: async ({ id: capsuleId, message }, context) => {
      const viewer = need(context, 'editor')
      const ref = db.collection('timeCapsules').doc(capsuleId)
      await db.runTransaction(async (tx) => {
        const capsule = await tx.get(ref)
        if (!capsule.exists || capsule.get('deletedAt')) throw gone()
        if (capsule.get('state') !== 'empty') throw invalid('This capsule is already sealed.')
        // Nothing on the site reads capsuleSecrets. Only the unsealCapsules function opens it.
        tx.create(db.collection('capsuleSecrets').doc(capsuleId), {
          body: message,
          unlockYear: capsule.get('unlockYear'),
        })
        tx.update(ref, {
          state: 'sealed',
          sealedBy: viewer.uid,
          sealedAt: new Date().toISOString(),
          ...stamp(viewer.uid),
        })
      })
      return { ok: true }
    },
  }),

  dashboard: defineAction({
    handler: async (_input, context) => {
      const viewer = need(context, 'editor')
      const [members, media, stories, wishes, albums, dates, storage, activity] = await Promise.all([
        list(viewer, 'members'),
        list(viewer, 'media'),
        list(viewer, 'stories'),
        list(viewer, 'wishes'),
        list(viewer, 'albums'),
        upcoming(viewer, 45),
        db.collection('settings').doc('storage').get(),
        hasRole(viewer, 'admin') ? db.collection('auditLog').orderBy('at', 'desc').limit(12).get() : null,
      ])
      const pending = (items: { status: string }[]) =>
        items.filter((item) => item.status === 'pending').length
      return {
        counts: {
          Members: members.length,
          Photos: media.filter((m) => m.type === 'image').length,
          Videos: media.filter((m) => m.type === 'video').length,
          Albums: albums.length,
          Stories: stories.filter((s) => s.status === 'published').length,
        },
        pending: { Photos: pending(media), Stories: pending(stories), Wishes: pending(wishes) },
        upcoming: dates,
        storageBytes: (storage.get('bytes') as number | undefined) ?? null,
        activity: activity?.docs.map((doc) => toDoc<AuditEntry>(doc)) ?? [],
      }
    },
  }),

  audit: defineAction({
    input: z.object({ collection: collection.nullable(), before: z.iso.datetime().nullable() }),
    handler: async ({ collection: name, before }, context) => {
      need(context, 'admin')
      let query = db.collection('auditLog').orderBy('at', 'desc').limit(50)
      if (name) query = query.where('collection', '==', name)
      if (before) query = query.startAfter(new Date(before))
      return (await query.get()).docs.map((doc) => toDoc<AuditEntry>(doc))
    },
  }),

  trash: defineAction({
    handler: async (_input, context) => {
      need(context, 'admin')
      const snapshot = await db.collection('trash').orderBy('deletedAt', 'desc').limit(300).get()
      return snapshot.docs.map((doc) =>
        toDoc<{ id: string; collection: Collection; docId: string; title: string; deletedAt: string }>(doc),
      )
    },
  }),

  pollResults: defineAction({
    handler: async (_input, context) => {
      need(context, 'editor')
      const votes = await db.collection('pollVotes').get()
      const results: Record<string, Record<number, number>> = {}
      for (const vote of votes.docs) {
        const { pollId, option } = vote.data() as { pollId: string; option: number }
        results[pollId] ??= {}
        const counts = results[pollId]
        counts[option] = (counts[option] ?? 0) + 1
      }
      return results
    },
  }),

  revokeSessions: defineAction({
    input: z.object({ email: z.email() }),
    handler: async ({ email }, context) => {
      need(context, 'admin')
      const user = await auth.getUserByEmail(email).catch(() => null)
      if (!user) throw invalid('This person has not signed in yet.')
      await auth.revokeRefreshTokens(user.uid)
      return { ok: true }
    },
  }),

  resendInvite: defineAction({
    input: z.object({ email: z.email() }),
    handler: async ({ email }, context) => {
      const viewer = need(context, 'admin')
      const invite = await db.collection('invites').doc(email).get()
      if (!invite.exists || invite.get('deletedAt')) throw gone()
      await db
        .collection('mailQueue')
        .add({ template: 'invite', to: email, vars: {}, status: 'queued', ...birth(viewer.uid) })
      return { ok: true }
    },
  }),

  settings: defineAction({
    handler: async (_input, context) => {
      const viewer = need(context, 'editor')
      const [site, emails, requests] = await Promise.all([
        getSettings(),
        db.collection('settings').doc('emails').get(),
        hasRole(viewer, 'admin') ? db.collection('removalRequests').where('state', '==', 'open').get() : null,
      ])
      const templates = emailSettings.safeParse(emails.data()?.templates)
      return {
        site,
        emails: templates.success ? templates.data : null,
        removalRequests:
          requests?.docs.map((doc) =>
            toDoc<{ id: string; what: string; email: string; memberId: string | null; createdAt: string }>(
              doc,
            ),
          ) ?? [],
      }
    },
  }),

  saveSite: defineAction({
    input: z.record(z.string(), z.unknown()),
    handler: async (input, context) => {
      // Editors curate the home page; everything else here is for admins.
      const viewer = need(context, 'editor')
      const keys = Object.keys(input)
      const curated = ['hero', 'grandparentsPhoto', 'featuredStoryId', 'banner', 'festivalTheme']
      if (keys.some((key) => !curated.includes(key))) need(context, 'admin')
      const parsed = siteSettings.safeParse({ ...(await getSettings()), ...input })
      if (!parsed.success) throw invalid(parsed.error.issues[0]?.message ?? 'Check this form.')
      const changed = Object.fromEntries(Object.entries(parsed.data).filter(([key]) => keys.includes(key)))
      await db
        .collection('settings')
        .doc('site')
        .set({ ...changed, ...stamp(viewer.uid) }, { merge: true })
      forgetSettings()
      return { ok: true }
    },
  }),

  saveEmails: defineAction({
    input: emailSettings,
    handler: async (templates, context) => {
      const viewer = need(context, 'admin')
      await db
        .collection('settings')
        .doc('emails')
        .set({ templates, ...stamp(viewer.uid) })
      return { ok: true }
    },
  }),

  testEmail: defineAction({
    input: z.object({ template: z.enum(EMAIL_TEMPLATES) }),
    handler: async ({ template }, context) => {
      const viewer = need(context, 'admin')
      await db.collection('mailQueue').add({
        template,
        to: viewer.email,
        vars: { name: 'Test', title: 'Test', result: 'approved', note: '', day: 'today' },
        status: 'queued',
        ...birth(viewer.uid),
      })
      return { ok: true }
    },
  }),

  emailLog: defineAction({
    handler: async (_input, context) => {
      need(context, 'admin')
      const snapshot = await db.collection('mailQueue').orderBy('createdAt', 'desc').limit(50).get()
      return snapshot.docs.map((doc) =>
        toDoc<{
          id: string
          template: string
          to?: string
          status: string
          error?: string
          createdAt: string
        }>(doc),
      )
    },
  }),

  closeRemoval: defineAction({
    input: z.object({ id }),
    handler: async ({ id: requestId }, context) => {
      const viewer = need(context, 'admin')
      await db
        .collection('removalRequests')
        .doc(requestId)
        .update({ state: 'done', ...stamp(viewer.uid) })
      return { ok: true }
    },
  }),

  backups: defineAction({
    handler: async (_input, context) => {
      need(context, 'owner')
      const jobs = await db.collection('backupJobs').orderBy('createdAt', 'desc').limit(40).get()
      return jobs.docs.map((doc) =>
        toDoc<{ id: string; kind: string; path: string; status: string; error?: string; createdAt: string }>(
          doc,
        ),
      )
    },
  }),

  /** The function that watches backupJobs does the work, because an import can outlast a web request. */
  startBackupJob: defineAction({
    input: z.object({
      kind: z.enum(['backup', 'restore']),
      path: z
        .string()
        .regex(/^[\w-]*$/)
        .default(''),
    }),
    handler: async ({ kind, path }, context) => {
      const viewer = need(context, 'owner')
      if (kind === 'restore') {
        needRecent(viewer)
        const known = await db
          .collection('backupJobs')
          .where('path', '==', path)
          .where('status', '==', 'done')
          .get()
        if (!path || known.empty) throw invalid('Pick a finished backup to restore.')
      }
      await db
        .collection('backupJobs')
        .add({ kind, path: kind === 'restore' ? path : '', status: 'queued', ...birth(viewer.uid) })
      return { ok: true }
    },
  }),

  retryMedia: defineAction({
    input: z.object({ id }),
    handler: async ({ id: mediaId }, context) => {
      const viewer = need(context, 'editor')
      const ref = db.collection('media').doc(mediaId)
      const path: unknown = (await ref.get()).get('path')
      if (typeof path !== 'string' || !path) throw gone()
      // Copying a file onto itself makes Storage announce it again, which runs the pipeline again.
      await ref.update({ processing: 'waiting', ...stamp(viewer.uid) })
      await bucket.file(path).copy(bucket.file(path))
      return { ok: true }
    },
  }),
}
