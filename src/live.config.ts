import { defineLiveCollection } from 'astro:content'
import type { LiveLoader } from 'astro/loaders'
import { findBySlug, list } from '@/server/repo'
import type { Viewer } from '@/shared/roles'
import type { Doc } from '@/shared/schemas'

// Stories come straight from Firestore on every request. The reader is part of the query, so a page
// cannot ask for stories without saying who is asking.
const stories: LiveLoader<
  Doc<'stories'>,
  { viewer: Viewer | null; slug: string },
  { viewer: Viewer | null }
> = {
  name: 'firestore-stories',
  async loadCollection({ filter }) {
    try {
      const docs = await list(filter?.viewer ?? null, 'stories')
      return { entries: docs.map((data) => ({ id: data.id, data })) }
    } catch (error) {
      return { error: error as Error }
    }
  },
  async loadEntry({ filter }) {
    try {
      const data = await findBySlug(filter.viewer, 'stories', filter.slug)
      return data ? { id: data.id, data } : undefined
    } catch (error) {
      return { error: error as Error }
    }
  },
}

export const collections = { stories: defineLiveCollection({ loader: stories }) }
