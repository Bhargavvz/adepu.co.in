import { actions } from 'astro:actions'
import { type ReactNode, useState } from 'react'
import { richTextToHtml } from '@/lib/rich-text'
import { imageUrl } from '@/shared/images'
import { attempt, reload, run, useCollection } from '../data'
import { photoOf } from '../PhotoPicker'
import { Heading, Status } from '../ui'

type Reviewed = 'media' | 'stories' | 'wishes'

function Queue({
  name,
  title,
  show,
}: {
  name: Reviewed
  title: string
  // biome-ignore lint/suspicious/noExplicitAny: each queue shows its own kind of document
  show: (doc: any) => ReactNode
}) {
  const { docs, ready, error } = useCollection(name)
  const [picked, setPicked] = useState<string[]>([])
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const pending = docs
    .filter((doc) => doc.status === 'pending')
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  // Someone else may have handled a picked one in the meantime.
  const chosen = picked.filter((id) => pending.some((doc) => doc.id === id))

  const decide = async (approve: boolean) => {
    setBusy(true)
    const ok = await attempt(
      () => run(actions.admin.review({ collection: name, ids: chosen, approve, note })),
      `${chosen.length} ${approve ? 'approved' : 'sent back'}. They get an email.`,
    )
    if (ok) {
      setPicked([])
      setNote('')
      await reload(name)
    }
    setBusy(false)
  }

  return (
    <section className="mb-12">
      <h2 className="mb-3 text-2xl">
        {title} {ready && <span className="label">{pending.length} waiting</span>}
      </h2>
      <Status
        ready={ready}
        error={error}
        retry={() => reload(name)}
        empty={pending.length === 0 && 'Nothing is waiting here.'}
      >
        <button
          type="button"
          className="button quiet mb-3"
          onClick={() => setPicked(chosen.length === pending.length ? [] : pending.map((doc) => doc.id))}
        >
          {chosen.length === pending.length ? 'Pick none' : 'Pick all'}
        </button>
        <ul className={name === 'media' ? 'grid grid-cols-2 gap-4 md:grid-cols-4' : 'space-y-4'}>
          {pending.map((doc) => (
            <li
              key={doc.id}
              className={`border p-3 ${chosen.includes(doc.id) ? 'border-ink' : 'border-edge'}`}
            >
              <label className="flex min-h-11 items-center gap-3 font-medium">
                <input
                  type="checkbox"
                  className="size-5"
                  checked={chosen.includes(doc.id)}
                  onChange={(e) =>
                    setPicked(e.target.checked ? [...chosen, doc.id] : chosen.filter((id) => id !== doc.id))
                  }
                />
                Pick
              </label>
              {show(doc)}
            </li>
          ))}
        </ul>
        {chosen.length > 0 && (
          <div className="sticky bottom-0 mt-4 flex flex-wrap items-end gap-3 border border-muted bg-paper p-4">
            <label className="field grow">
              <span>Note to the sender, optional</span>
              <input
                className="input"
                maxLength={500}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </label>
            <button type="button" className="button" disabled={busy} onClick={() => decide(true)}>
              Approve {chosen.length}
            </button>
            <button type="button" className="button danger" disabled={busy} onClick={() => decide(false)}>
              Send back {chosen.length}
            </button>
          </div>
        )}
      </Status>
    </section>
  )
}

export default function Approvals() {
  return (
    <>
      <Heading title="Approvals" />
      <Queue
        name="media"
        title="Photos and videos"
        show={(doc) => {
          const photo = photoOf(doc)
          if (photo) {
            return (
              <a href={imageUrl(photo.path, photo.w, 2400)} target="_blank" rel="noreferrer">
                <img
                  src={imageUrl(photo.path, photo.w, 480)}
                  alt={doc.alt || doc.caption || 'Photo waiting for approval'}
                  loading="lazy"
                  className="aspect-square w-full object-contain"
                />
              </a>
            )
          }
          if (doc.type === 'video') {
            // biome-ignore lint/a11y/useMediaCaption: family videos have no caption file
            return <video controls preload="none" src={`/media/${doc.id}/original`} className="w-full" />
          }
          return (
            <p>{doc.processing === 'failed' ? 'This file could not be read.' : 'Still getting ready.'}</p>
          )
        }}
      />
      <Queue
        name="stories"
        title="Stories"
        show={(doc) => (
          <details>
            <summary className="text-xl">{doc.title}</summary>
            <div
              className="mt-3 max-w-prose space-y-3"
              // biome-ignore lint/security/noDangerouslySetInnerHtml: richTextToHtml escapes all text
              dangerouslySetInnerHTML={{ __html: richTextToHtml(doc.body) }}
            />
          </details>
        )}
      />
      <Queue
        name="wishes"
        title="Wishes"
        show={(doc) => (
          <p>
            “{doc.message}” <span className="label">{doc.authorName}</span>
          </p>
        )}
      />
    </>
  )
}
