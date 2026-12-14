import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { localeOf, localPath } from '@/i18n'
import type { PhotoItem } from '@/server/photos'
import { formatFamilyDate } from '@/shared/dates'
import { imageUrl, srcSet } from '@/shared/images'
import { Icon } from './Icon'

const locale = localeOf(location.pathname)
const labels =
  locale === 'te'
    ? {
        close: 'మూసివేయి',
        previous: 'ముందు ఫోటో',
        next: 'తర్వాతి ఫోటో',
        zoom: 'పెద్దగా చూడు',
        download: 'దించుకో',
        failed: 'ఈ ఫోటో తెరుచుకోలేదు.',
      }
    : {
        close: 'Close',
        previous: 'Previous photo',
        next: 'Next photo',
        zoom: 'Zoom',
        download: 'Download',
        failed: 'This photo did not load.',
      }

function Lightbox({ items, start, onClose }: { items: PhotoItem[]; start: number; onClose: () => void }) {
  const [index, setIndex] = useState(start)
  const [zoomed, setZoomed] = useState(false)
  const [failed, setFailed] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const touch = useRef<{ x: number; y: number } | null>(null)
  const item = items[index] as PhotoItem

  const go = (by: number) => {
    setZoomed(false)
    setFailed(false)
    setIndex((i) => (i + by + items.length) % items.length)
  }

  useEffect(() => dialog.current?.showModal(), [])

  // The neighbours are fetched early so a swipe feels instant.
  useEffect(() => {
    for (const by of [1, -1]) {
      const near = items[(index + by + items.length) % items.length]
      if (near?.type === 'image') new Image().src = imageUrl(near.photo.path, near.photo.w, 1600)
    }
  }, [index, items])

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      aria-label={item.alt || item.caption || 'Photo'}
      className="m-0 h-dvh max-h-none w-screen max-w-none bg-[#14110d] text-[#ede4d3] backdrop:bg-[#14110d]"
      onKeyDown={(event) => {
        if (items.length < 2) return
        if (event.key === 'ArrowRight') go(1)
        if (event.key === 'ArrowLeft') go(-1)
      }}
    >
      <div className="grid h-full grid-rows-[auto_1fr_auto]">
        <div className="flex items-center gap-1 p-2">
          <span className="label mr-auto pl-2 text-[#b8ab98]" aria-live="polite">
            {index + 1} / {items.length}
          </span>
          {item.type === 'image' && (
            <button
              type="button"
              className="p-3"
              aria-label={labels.zoom}
              aria-pressed={zoomed}
              onClick={() => setZoomed(!zoomed)}
            >
              <Icon name={zoomed ? 'minus' : 'plus'} />
            </button>
          )}
          <a
            className="p-3"
            href={`/media/${item.id}/original?download`}
            aria-label={labels.download}
            download
          >
            <Icon name="download" />
          </a>
          <button
            type="button"
            className="p-3"
            aria-label={labels.close}
            onClick={() => dialog.current?.close()}
          >
            <Icon name="close" />
          </button>
        </div>

        <div
          className={`relative min-h-0 ${zoomed ? 'overflow-auto' : 'grid touch-pan-y place-items-center overflow-hidden'}`}
          onPointerDown={(event) => {
            touch.current = { x: event.clientX, y: event.clientY }
          }}
          onPointerUp={(event) => {
            const from = touch.current
            touch.current = null
            if (!from || zoomed || items.length < 2 || event.pointerType === 'mouse') return
            const dx = event.clientX - from.x
            if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(event.clientY - from.y) * 1.5)
              go(dx < 0 ? 1 : -1)
          }}
        >
          {item.type === 'video' ? (
            // biome-ignore lint/a11y/useMediaCaption: family videos have no caption files
            <video
              key={item.id}
              src={`/media/${item.id}/original`}
              controls
              playsInline
              className="max-h-full max-w-full"
            />
          ) : failed ? (
            <p>{labels.failed}</p>
          ) : (
            <picture key={item.id} className={zoomed ? '' : 'contents'}>
              <source
                type="image/avif"
                srcSet={srcSet(item.photo.path, item.photo.w, 'avif')}
                sizes={zoomed ? '2400px' : '100vw'}
              />
              <img
                src={imageUrl(item.photo.path, item.photo.w, zoomed ? 2400 : 1600)}
                alt={item.alt}
                draggable={false}
                onError={() => setFailed(true)}
                className={
                  zoomed ? 'w-[220vw] max-w-none lg:w-[160vw]' : 'max-h-full max-w-full object-contain'
                }
              />
            </picture>
          )}
          {items.length > 1 && !zoomed && (
            <>
              <button
                type="button"
                className="absolute inset-y-1/3 left-0 p-4"
                aria-label={labels.previous}
                onClick={() => go(-1)}
              >
                <Icon name="left" size={30} />
              </button>
              <button
                type="button"
                className="absolute inset-y-1/3 right-0 p-4"
                aria-label={labels.next}
                onClick={() => go(1)}
              >
                <Icon name="right" size={30} />
              </button>
            </>
          )}
        </div>

        <div className="flex min-h-16 flex-wrap items-center gap-x-5 gap-y-1 p-4">
          {item.caption && <p className="hand text-xl">{item.caption}</p>}
          {item.takenAt && <p className="label text-[#b8ab98]">{formatFamilyDate(item.takenAt, locale)}</p>}
          {item.people.map((person) => (
            <a
              key={person.slug}
              className="link inline-flex min-h-11 items-center"
              href={localPath(locale, `/members/${person.slug}`)}
            >
              {person.name}
            </a>
          ))}
        </div>
      </div>
    </dialog>
  )
}

export function openLightbox(items: PhotoItem[], start: number, opener: HTMLElement) {
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  root.render(
    <Lightbox
      items={items}
      start={start}
      onClose={() => {
        root.unmount()
        host.remove()
        opener.focus()
      }}
    />,
  )
}
