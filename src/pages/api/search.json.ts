import type { APIRoute } from 'astro'
import { richTextToPlain } from '@/lib/rich-text'
import { list } from '@/server/repo'

export interface SearchEntry {
  kind: 'member' | 'story' | 'album' | 'recipe' | 'event' | 'page'
  title: string
  telugu: string
  text: string
  href: string
}

/** Everything this person may find. It is built per request, so it never holds more than they may see. */
export const GET: APIRoute = async ({ locals }) => {
  const { viewer } = locals
  const [members, stories, albums, recipes, events] = await Promise.all([
    list(viewer, 'members'),
    list(viewer, 'stories'),
    list(viewer, 'albums'),
    list(viewer, 'recipes'),
    list(viewer, 'events'),
  ])
  const entries: SearchEntry[] = [
    ...members
      .sort((a, b) => a.order - b.order)
      .map((m) => ({
        kind: 'member' as const,
        title: m.fullName,
        telugu: m.teluguName,
        text: [m.roleLabel, m.profession, m.education, m.city].join(' '),
        href: `/members/${m.slug}`,
      })),
    ...stories.map((s) => ({
      kind: 'story' as const,
      title: s.title,
      telugu: '',
      text: `${s.era} ${s.excerpt} ${richTextToPlain(s.body).slice(0, 600)}`,
      href: `/stories/${s.slug}`,
    })),
    ...albums.map((a) => ({
      kind: 'album' as const,
      title: a.title,
      telugu: '',
      text: a.category,
      href: `/gallery/${a.slug}`,
    })),
    ...recipes.map((r) => ({
      kind: 'recipe' as const,
      title: r.title,
      telugu: r.teluguTitle,
      text: `${r.festival ?? ''} ${r.ingredients}`,
      href: `/recipes#${r.slug}`,
    })),
    ...events.map((e) => ({
      kind: 'event' as const,
      title: e.title,
      telugu: '',
      text: e.description,
      href: `/events?view=list#${e.id}`,
    })),
  ]
  return Response.json(entries)
}
