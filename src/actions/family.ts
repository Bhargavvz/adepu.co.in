import { defineAction } from 'astro:actions'
import { z } from 'zod'
import { db } from '@/server/firebase'
import { birth, find, stamp } from '@/server/repo'
import { hasRole } from '@/shared/roles'
import { ERAS, ownProfile, schemas } from '@/shared/schemas'
import { gone, invalid, need } from './guard'

const id = z.string().regex(/^[^/]{1,128}$/)

const toRichText = (text: string) => ({
  type: 'doc' as const,
  content: text
    .split(/\n\s*\n/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => ({ type: 'paragraph', content: [{ type: 'text', text: block }] })),
})

/** What every signed-in family member may do. */
export const family = {
  saveProfile: defineAction({
    input: ownProfile,
    handler: async (input, context) => {
      const viewer = need(context, 'member')
      if (!viewer.memberId)
        throw invalid('Your sign-in is not linked to a person yet. Ask an admin to link it.')
      const ref = db.collection('members').doc(viewer.memberId)
      if (!(await ref.get()).exists) throw gone()
      await ref.update({ ...input, ...stamp(viewer.uid) })
      return { ok: true }
    },
  }),

  requestRemoval: defineAction({
    input: z.object({ what: z.string().trim().min(3).max(1000) }),
    handler: async ({ what }, context) => {
      const viewer = need(context, 'member')
      await db.collection('removalRequests').add({
        what,
        from: viewer.uid,
        email: viewer.email,
        memberId: viewer.memberId,
        state: 'open',
        ...birth(viewer.uid),
      })
      return { ok: true }
    },
  }),

  /** Reserves a media document. The browser then uploads the file to the returned path. */
  createMedia: defineAction({
    input: z.object({
      type: z.enum(['image', 'video']),
      albumId: id.nullable(),
      caption: z.string().trim().max(500).default(''),
    }),
    handler: async (input, context) => {
      const viewer = need(context, 'member')
      if (input.albumId && !(await find(viewer, 'albums', input.albumId))) throw gone()
      const ref = db.collection('media').doc()
      await ref.create({
        ...schemas.media.parse({
          ...input,
          uploadedBy: viewer.uid,
          status: hasRole(viewer, 'editor') ? 'approved' : 'pending',
        }),
        ...birth(viewer.uid),
      })
      return { id: ref.id, path: `originals/${viewer.uid}/${ref.id}` }
    },
  }),

  submitStory: defineAction({
    input: z.object({
      title: z.string().trim().min(1).max(160),
      era: z.enum(ERAS),
      text: z.string().trim().min(1).max(20_000),
    }),
    handler: async ({ title, era, text }, context) => {
      const viewer = need(context, 'member')
      const ref = db.collection('stories').doc()
      await ref.create({
        ...schemas.stories.parse({
          title,
          era,
          slug: `story-${ref.id.toLowerCase()}`,
          body: toRichText(text),
          authorId: viewer.uid,
          status: 'pending',
        }),
        ...birth(viewer.uid),
      })
      return { ok: true }
    },
  }),

  sendWish: defineAction({
    input: z.object({ message: z.string().trim().min(1).max(500), forMemberId: id.nullable() }),
    handler: async (input, context) => {
      const viewer = need(context, 'member')
      const me = viewer.memberId ? await find(viewer, 'members', viewer.memberId) : null
      await db.collection('wishes').add({
        ...schemas.wishes.parse({ ...input, authorId: viewer.uid, authorName: me?.displayName ?? '' }),
        ...birth(viewer.uid),
      })
      return { ok: true }
    },
  }),

  vote: defineAction({
    input: z.object({ pollId: id, option: z.number().int().min(0) }),
    handler: async ({ pollId, option }, context) => {
      const viewer = need(context, 'member')
      const poll = await find(viewer, 'polls', pollId)
      if (!poll) throw gone()
      if (poll.state !== 'open') throw invalid('This poll is closed.')
      if (option >= poll.options.length) throw invalid('Pick one of the options.')
      // create() fails when the document exists, so one person has one vote even with two taps at once.
      try {
        await db
          .collection('pollVotes')
          .doc(`${pollId}_${viewer.uid}`)
          .create({ pollId, uid: viewer.uid, option, ...birth(viewer.uid) })
      } catch (error) {
        const ALREADY_EXISTS = 6
        if ((error as { code?: number }).code === ALREADY_EXISTS) {
          throw invalid('You have already voted in this poll.')
        }
        throw error
      }
      return { ok: true }
    },
  }),

  rsvp: defineAction({
    input: z.object({
      eventId: id,
      answer: z.enum(['yes', 'maybe', 'no']),
      guests: z.number().int().min(0).max(20).default(0),
    }),
    handler: async ({ eventId, answer, guests }, context) => {
      const viewer = need(context, 'member')
      const event = await find(viewer, 'events', eventId)
      if (!event) throw gone()
      if (!event.rsvpEnabled) throw invalid('This event is not taking replies.')
      await db
        .collection('rsvps')
        .doc(`${eventId}_${viewer.uid}`)
        .set({ eventId, uid: viewer.uid, memberId: viewer.memberId, answer, guests, ...birth(viewer.uid) })
      return { ok: true }
    },
  }),
}
