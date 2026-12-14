import { useEffect, useRef, useState } from 'react'
import { imageUrl } from '@/shared/images'
import type { Doc, Photo } from '@/shared/schemas'
import { attempt, reload, useCollection } from './data'

export const photoOf = (media: Doc<'media'>): Photo | null =>
  media.type === 'image' && media.processing === 'ready'
    ? { path: `media/${media.id}`, blurhash: media.blurhash, w: media.w, h: media.h }
    : null

/** Choose a photo from the library, or add a new one on the spot. */
export function PhotoPicker({ onPick, onClose }: { onPick: (photo: Photo) => void; onClose: () => void }) {
  const { docs, ready } = useCollection('media')
  const { docs: albums } = useCollection('albums')
  const [album, setAlbum] = useState('')
  const [busy, setBusy] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => dialog.current?.showModal(), [])
  const photos = docs
    .filter((m) => m.status === 'approved' && (!album || m.albumId === album))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))

  const upload = async (files: FileList | null) => {
    if (!files?.length) return
    setBusy(true)
    await attempt(async () => {
      const { uploadFile } = await import('@/lib/upload')
      for (const file of files) await uploadFile(file, album || null, () => {})
    }, 'Uploaded. New photos take a few seconds to get ready.')
    setBusy(false)
    reload('media')
  }

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      aria-label="Choose a photo"
      className="m-auto h-[85dvh] w-[min(64rem,calc(100vw-2rem))] border border-muted bg-sheet p-5 text-ink backdrop:bg-ink/50"
    >
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <select
          className="input w-auto"
          aria-label="Album"
          value={album}
          onChange={(e) => setAlbum(e.target.value)}
        >
          <option value="">All albums</option>
          {albums.map((a) => (
            <option key={a.id} value={a.id}>
              {a.title}
            </option>
          ))}
        </select>
        <label className="button quiet">
          {busy ? 'Uploading' : 'Upload'}
          <input
            type="file"
            accept="image/*"
            multiple
            className="sr-only"
            disabled={busy}
            onChange={(e) => upload(e.target.files)}
          />
        </label>
        <button type="button" className="button quiet" onClick={() => reload('media')}>
          Refresh
        </button>
        <button type="button" className="button quiet ml-auto" onClick={() => dialog.current?.close()}>
          Close
        </button>
      </div>
      {ready && photos.length === 0 && <p>No photos here yet. Upload the first one.</p>}
      <ul className="grid grid-cols-3 gap-3 sm:grid-cols-5">
        {photos.map((media) => {
          const photo = photoOf(media)
          return (
            photo && (
              <li key={media.id}>
                <button type="button" className="block w-full" onClick={() => onPick(photo)}>
                  <img
                    src={imageUrl(photo.path, photo.w, 480)}
                    alt={media.alt || media.caption || 'Photo without a caption'}
                    loading="lazy"
                    className="aspect-square w-full object-cover"
                  />
                </button>
              </li>
            )
          )
        })}
      </ul>
    </dialog>
  )
}
