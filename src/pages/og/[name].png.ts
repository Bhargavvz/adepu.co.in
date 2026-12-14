import fraunces from '@fontsource/fraunces/files/fraunces-latin-400-normal.woff?inline'
import type { APIRoute } from 'astro'
import satori from 'satori'
import sharp from 'sharp'
import { t } from '@/i18n'
import { bucket } from '@/server/firebase'
import { find, getSettings } from '@/server/repo'
import { widthsFor } from '@/shared/images'
import { kolamSvg } from '@/shared/kolam'
import type { Photo } from '@/shared/schemas'

const WIDTH = 1200
const HEIGHT = 630
const font = Buffer.from(fraunces.slice(fraunces.indexOf(',') + 1), 'base64')

/** Only a photo the whole internet may already see can become the share image. */
async function fromPhoto(photo: Photo): Promise<Buffer | null> {
  const id = photo.path.replace('media/', '')
  if (!(await find(null, 'media', id))) return null
  const width = widthsFor(photo.w).find((size) => size >= WIDTH) ?? widthsFor(photo.w).at(-1)
  const [file] = await bucket.file(`media/${id}/${width}.webp`).download()
  return sharp(file)
    .resize(WIDTH, HEIGHT, { fit: 'cover', position: 'attention' })
    .jpeg({ quality: 82 })
    .toBuffer()
}

const box = (style: Record<string, unknown>, children: unknown) => ({
  type: 'div',
  props: { style: { display: 'flex', ...style }, children },
})

async function drawn(title: string, site: string, line: string): Promise<Buffer> {
  const kolam = `data:image/svg+xml;base64,${Buffer.from(kolamSvg('adepu-1975', '#6e4d32', 5)).toString('base64')}`
  const svg = await satori(
    box({ width: '100%', height: '100%', background: '#f6f0e4', color: '#1f1a14', fontFamily: 'Fraunces' }, [
      box(
        { flexDirection: 'column', justifyContent: 'space-between', width: 720, padding: '64px 0 64px 72px' },
        [
          box({ fontSize: 34, color: '#6e4d32' }, title === site ? 'Hyderabad, Telangana' : site),
          box({ fontSize: title.length > 18 ? 88 : 108, lineHeight: 1, letterSpacing: -3 }, title),
          box({ fontSize: 30, lineHeight: 1.35, color: '#5b4f42', maxWidth: 600 }, line),
        ],
      ),
      {
        type: 'img',
        props: { src: kolam, width: 620, height: 620, style: { position: 'absolute', right: -130, top: 5 } },
      },
    ]) as never,
    { width: WIDTH, height: HEIGHT, fonts: [{ name: 'Fraunces', data: font, weight: 400, style: 'normal' }] },
  )
  return sharp(Buffer.from(svg)).png().toBuffer()
}

export const GET: APIRoute = async ({ params }) => {
  const words = t('en')
  const titles: Record<string, string> = {
    home: words.site,
    about: words.nav.about,
    tree: words.nav.tree,
    stories: words.nav.stories,
  }
  const title = titles[params.name ?? '']
  if (!title) return new Response('Not found', { status: 404 })
  const settings = await getSettings()
  const photo = settings.shareImage && (await fromPhoto(settings.shareImage).catch(() => null))
  const image =
    photo ||
    (await drawn(title === words.site ? settings.title : title, settings.title, settings.description))
  return new Response(new Uint8Array(image), {
    headers: {
      'Content-Type': photo ? 'image/jpeg' : 'image/png',
      'Cache-Control': 'public, max-age=3600, s-maxage=3600',
    },
  })
}
