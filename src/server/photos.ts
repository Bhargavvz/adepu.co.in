import type { Viewer } from '@/shared/roles'
import type { Doc, Photo } from '@/shared/schemas'
import { list } from './repo'

/** What a grid and the lightbox need to show one photo or video. */
export interface PhotoItem {
  id: string
  type: 'image' | 'video'
  photo: Photo
  alt: string
  caption: string
  takenAt: string | null
  people: { name: string; slug: string }[]
}

/** Null while the photo is still being processed. Videos have no still image, so they get a plain 16:9 frame. */
export function toPhoto(media: Doc<'media'>): Photo | null {
  if (media.processing !== 'ready') return null
  const path = `media/${media.id}`
  if (media.type === 'video') return { path, blurhash: '', w: 1600, h: 900 }
  return media.w > 0 && media.h > 0 ? { path, blurhash: media.blurhash, w: media.w, h: media.h } : null
}

/** Every finished photo the viewer may see, newest first, with the people in it. */
export async function loadPhotos(viewer: Viewer | null): Promise<(PhotoItem & { albumId: string | null })[]> {
  const [media, tags, members] = await Promise.all([
    list(viewer, 'media'),
    list(viewer, 'mediaTags'),
    list(viewer, 'members'),
  ])
  const byId = new Map(members.map((m) => [m.id, { name: m.displayName, slug: m.slug }]))
  return media
    .filter((m) => m.status === 'approved')
    .sort((a, b) => a.order - b.order || (b.takenAt ?? b.createdAt).localeCompare(a.takenAt ?? a.createdAt))
    .flatMap((m) => {
      const photo = toPhoto(m)
      if (!photo) return []
      const people = tags.filter((tag) => tag.mediaId === m.id).flatMap((tag) => byId.get(tag.memberId) ?? [])
      const alt = m.alt || m.caption || people.map((p) => p.name).join(', ')
      return [
        {
          id: m.id,
          type: m.type,
          photo,
          alt,
          caption: m.caption,
          takenAt: m.takenAt,
          people,
          albumId: m.albumId,
        },
      ]
    })
}
