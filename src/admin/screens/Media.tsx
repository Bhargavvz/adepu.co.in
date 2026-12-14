import { actions } from 'astro:actions'
import { type DragEvent, useEffect, useMemo, useRef, useState } from 'react'
import { imageUrl } from '@/shared/images'
import { type Doc, IMAGE_TYPES, VIDEO_TYPES } from '@/shared/schemas'
import { attempt, reload, remove, run, save, useCollection } from '../data'
import { Editor } from '../Editor'
import { confirm, toast } from '../feedback'
import { photoOf } from '../PhotoPicker'
import { MEDIA_FIELDS } from '../resources'
import { Heading, Status } from '../ui'

interface Upload {
  key: number
  name: string
  part: number
  error?: string
}
let nextKey = 1

/** Who is in the photo. Each tick saves by itself and shows at once. */
function People({ mediaId }: { mediaId: string }) {
  const { docs: members } = useCollection('members')
  const { docs: tags } = useCollection('mediaTags')
  const [saving, setSaving] = useState<Record<string, boolean>>({})

  const set = async (memberId: string, on: boolean) => {
    setSaving((old) => ({ ...old, [memberId]: on }))
    await attempt(async () => {
      const tag = tags.find((t) => t.mediaId === mediaId && t.memberId === memberId)
      if (on) await save('mediaTags', undefined, { mediaId, memberId })
      else if (tag) await run(actions.admin.remove({ collection: 'mediaTags', ids: [tag.id] }))
      await reload('mediaTags')
    })
    setSaving(({ [memberId]: _done, ...rest }) => rest)
  }

  return (
    <fieldset className="field">
      <legend className="mb-2 font-medium">Who is in it</legend>
      <div className="flex flex-wrap gap-2">
        {[...members]
          .sort((a, b) => a.order - b.order)
          .map(({ id, displayName }) => (
            <label key={id} className="chip">
              <input
                type="checkbox"
                checked={saving[id] ?? tags.some((t) => t.mediaId === mediaId && t.memberId === id)}
                disabled={id in saving}
                onChange={(event) => set(id, event.target.checked)}
              />
              {displayName}
            </label>
          ))}
      </div>
    </fieldset>
  )
}

export default function Media() {
  const { docs, ready, error } = useCollection('media')
  const { docs: albums } = useCollection('albums')
  const { docs: tags } = useCollection('mediaTags')
  const [album, setAlbum] = useState('')
  const [only, setOnly] = useState('')
  const [picked, setPicked] = useState<string[]>([])
  const [open, setOpen] = useState<string | null>(null)
  const [uploads, setUploads] = useState<Upload[]>([])
  const [over, setOver] = useState(false)
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const start = () => input.current?.click()
    window.addEventListener('admin:new', start)
    return () => window.removeEventListener('admin:new', start)
  }, [])

  const shown = useMemo(() => {
    const tagged = new Set(tags.map((tag) => tag.mediaId))
    return docs
      .filter((m) => !album || (album === 'none' ? !m.albumId : m.albumId === album))
      .filter((m) => {
        if (only === 'untagged') return !tagged.has(m.id)
        if (only === 'undescribed') return !m.alt && !m.caption
        if (only === 'failed') return m.processing === 'failed'
        if (only === 'public') return m.visibility === 'public'
        return m.status !== 'rejected' || only === 'rejected'
      })
      .filter((m) => only !== 'rejected' || m.status === 'rejected')
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  }, [docs, tags, album, only])
  const chosen = picked.filter((id) => shown.some((m) => m.id === id))

  // New files go through Cloud Functions, so look again while any of them are waiting.
  const waiting = docs.some(
    (m) => m.processing === 'waiting' && Date.now() - Date.parse(m.createdAt) < 10 * 60_000,
  )
  useEffect(() => {
    if (!waiting) return
    const timer = setInterval(() => reload('media'), 5000)
    return () => clearInterval(timer)
  }, [waiting])

  const update = (key: number, change: Partial<Upload>) =>
    setUploads((all) => all.map((item) => (item.key === key ? { ...item, ...change } : item)))

  const upload = async (files: Iterable<File>) => {
    const queue = [...files].map((file) => ({ file, key: nextKey++ }))
    if (queue.length === 0) return
    setUploads((all) => [...all, ...queue.map(({ file, key }) => ({ key, name: file.name, part: 0 }))])
    const { uploadFile } = await import('@/lib/upload')
    const target = album && album !== 'none' ? album : null
    const worker = async () => {
      for (let next = queue.shift(); next; next = queue.shift()) {
        const { file, key } = next
        try {
          await uploadFile(file, target, (part) => update(key, { part }))
          setUploads((all) => all.filter((item) => item.key !== key))
        } catch (problem) {
          update(key, { error: problem instanceof Error ? problem.message : 'This file did not arrive.' })
        }
      }
    }
    await Promise.all([worker(), worker(), worker()])
    reload('media')
  }
  const drop = (event: DragEvent) => {
    event.preventDefault()
    setOver(false)
    upload(event.dataTransfer.files)
  }

  const change = async (data: Partial<Doc<'media'>>, done: string) => {
    const ok = await attempt(async () => {
      for (const id of chosen) await save('media', id, data)
    }, done)
    if (ok) setPicked([])
  }

  const current = docs.find((m) => m.id === open)
  const photo = current && photoOf(current)

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: dropping files is an extra; the Upload button does the same
    <div
      onDragOver={(event) => {
        event.preventDefault()
        setOver(true)
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(false)
      }}
      onDrop={drop}
      className={over ? 'outline-4 outline-offset-8 outline-kumkum outline-dashed' : ''}
    >
      <Heading title="Photos and videos">
        <button type="button" className="button" onClick={() => input.current?.click()}>
          Upload
        </button>
        <input
          ref={input}
          type="file"
          multiple
          hidden
          accept={[...IMAGE_TYPES, ...VIDEO_TYPES, '.heic', '.heif'].join(',')}
          onChange={(event) => {
            upload(event.target.files ?? [])
            event.target.value = ''
          }}
        />
      </Heading>
      <p className="mb-4 max-w-prose">
        Drop files anywhere on this page. They go into the album chosen below.
      </p>

      {uploads.length > 0 && (
        <ul className="mb-6 divide-y divide-edge border border-edge px-4">
          {uploads.map((item) => (
            <li key={item.key} className="flex flex-wrap items-center gap-3 py-2">
              <span className="min-w-0 grow truncate">{item.name}</span>
              {item.error ? (
                <>
                  <span className="error">{item.error}</span>
                  <button
                    type="button"
                    className="button quiet"
                    onClick={() => setUploads((all) => all.filter((other) => other.key !== item.key))}
                  >
                    Dismiss
                  </button>
                </>
              ) : (
                <progress value={item.part} max={1} aria-label={`Uploading ${item.name}`} />
              )}
            </li>
          ))}
        </ul>
      )}

      <div className="mb-4 flex flex-wrap gap-3">
        <select
          className="input w-auto"
          aria-label="Album"
          data-filter
          value={album}
          onChange={(e) => setAlbum(e.target.value)}
        >
          <option value="">All albums</option>
          <option value="none">In no album</option>
          {albums.map((a) => (
            <option key={a.id} value={a.id}>
              {a.title}
            </option>
          ))}
        </select>
        <select
          className="input w-auto"
          aria-label="Show"
          value={only}
          onChange={(e) => setOnly(e.target.value)}
        >
          <option value="">Everything</option>
          <option value="untagged">Nobody tagged</option>
          <option value="undescribed">No caption or description</option>
          <option value="public">Public</option>
          <option value="failed">Could not be read</option>
          <option value="rejected">Sent back</option>
        </select>
        <button
          type="button"
          className="button quiet"
          onClick={() => setPicked(chosen.length === shown.length ? [] : shown.map((m) => m.id))}
        >
          {chosen.length > 0 && chosen.length === shown.length ? 'Pick none' : 'Pick all'}
        </button>
      </div>

      {chosen.length > 0 && (
        <div className="sticky top-0 z-10 mb-4 flex flex-wrap items-center gap-3 border border-muted bg-paper p-3">
          <span>{chosen.length} picked</span>
          <select
            className="input w-auto"
            aria-label="Move to album"
            value=""
            onChange={(e) => change({ albumId: e.target.value === 'none' ? null : e.target.value }, 'Moved.')}
          >
            <option value="">Move to…</option>
            <option value="none">No album</option>
            {albums.map((a) => (
              <option key={a.id} value={a.id}>
                {a.title}
              </option>
            ))}
          </select>
          <select
            className="input w-auto"
            aria-label="Who can see them"
            value=""
            onChange={async (e) => {
              const visibility = e.target.value as Doc<'media'>['visibility']
              if (
                visibility !== 'public' ||
                (await confirm(
                  'Show these to everyone?',
                  'Anyone on the internet will be able to open them. Ask the people in them first.',
                  'Make public',
                ))
              ) {
                change({ visibility }, 'Changed.')
              }
            }}
          >
            <option value="">Who can see…</option>
            <option value="family">The family</option>
            <option value="private">Admins only</option>
            <option value="public">Everyone</option>
          </select>
          <button
            type="button"
            className="button danger"
            onClick={async () => {
              if (
                await confirm(
                  `Delete ${chosen.length}?`,
                  'They stay in the trash for 30 days, then they are gone.',
                  'Delete',
                )
              ) {
                remove('media', chosen, `${chosen.length} photos and videos`)
                setPicked([])
              }
            }}
          >
            Delete
          </button>
        </div>
      )}

      <Status
        ready={ready}
        error={error}
        retry={() => reload('media')}
        empty={shown.length === 0 && 'No photos or videos here yet.'}
      >
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-6">
          {shown.map((media) => {
            const thumb = photoOf(media)
            const label =
              media.caption ||
              media.alt ||
              (media.type === 'video' ? 'Video without a caption' : 'Photo without a caption')
            return (
              <li
                key={media.id}
                className={`relative border ${chosen.includes(media.id) ? 'border-ink' : 'border-edge'}`}
              >
                <label className="absolute top-0 left-0 grid size-11 place-items-center bg-paper">
                  <input
                    type="checkbox"
                    className="size-5"
                    aria-label={`Pick: ${label}`}
                    checked={chosen.includes(media.id)}
                    onChange={(e) =>
                      setPicked(
                        e.target.checked ? [...chosen, media.id] : chosen.filter((id) => id !== media.id),
                      )
                    }
                  />
                </label>
                <button type="button" className="block w-full text-left" onClick={() => setOpen(media.id)}>
                  {thumb ? (
                    <img
                      src={imageUrl(thumb.path, thumb.w, 480)}
                      alt={label}
                      loading="lazy"
                      className="aspect-square w-full object-cover"
                    />
                  ) : (
                    <span className="grid aspect-square place-items-center p-3 pt-12 text-center">
                      {media.processing === 'failed'
                        ? 'Could not be read'
                        : media.processing === 'waiting'
                          ? 'Getting ready'
                          : label}
                    </span>
                  )}
                  <span className="label block truncate p-2">
                    {media.status === 'pending'
                      ? 'Waiting for approval'
                      : media.visibility === 'public'
                        ? 'Public'
                        : media.caption || 'No caption'}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      </Status>

      {current && (
        <Editor
          key={current.id}
          collection="media"
          title={current.type === 'video' ? 'Video' : 'Photo'}
          fields={MEDIA_FIELDS}
          doc={{ ...current }}
          defaults={{}}
          onClose={() => setOpen(null)}
        >
          {() => (
            <>
              <People mediaId={current.id} />
              {photo && (
                <img src={imageUrl(photo.path, photo.w, 960)} alt="" className="max-h-96 object-contain" />
              )}
              {current.type === 'video' && (
                // biome-ignore lint/a11y/useMediaCaption: family videos have no caption file
                <video controls preload="metadata" src={`/media/${current.id}/original`} />
              )}
              <div className="flex flex-wrap gap-3">
                {photo && current.albumId && (
                  <button
                    type="button"
                    className="button quiet"
                    onClick={() =>
                      attempt(
                        () => save('albums', current.albumId as string, { cover: photo }),
                        'This is now the album cover.',
                      )
                    }
                  >
                    Use as album cover
                  </button>
                )}
                {current.processing === 'failed' && (
                  <button
                    type="button"
                    className="button quiet"
                    onClick={() =>
                      attempt(async () => {
                        await run(actions.admin.retryMedia({ id: current.id }))
                        toast('Trying again.')
                        await reload('media')
                      })
                    }
                  >
                    Try again
                  </button>
                )}
              </div>
            </>
          )}
        </Editor>
      )}
    </div>
  )
}
