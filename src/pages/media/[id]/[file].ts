import { Readable } from 'node:stream'
import type { APIRoute } from 'astro'
import { bucket, emulated } from '@/server/firebase'
import { find } from '@/server/repo'

const TYPES: Record<string, string> = { avif: 'image/avif', webp: 'image/webp' }
const missing = () => new Response('Not found', { status: 404 })

/** /media/<id>/960.avif for a processed size, /media/<id>/original to play a video or download a photo. */
export const GET: APIRoute = async ({ params, locals, redirect, url }) => {
  const { id, file } = params
  if (!id || !file) return missing()
  const media = await find(locals.viewer, 'media', id)
  if (!media) return missing()

  if (file === 'original') {
    if (!locals.viewer || !media.path) return missing()
    const original = bucket.file(media.path)
    if (!emulated) {
      const [signed] = await original.getSignedUrl({
        action: 'read',
        expires: Date.now() + 15 * 60 * 1000,
        ...(url.searchParams.has('download') && { responseDisposition: 'attachment' }),
      })
      return redirect(signed, 302)
    }
    return new Response(Readable.toWeb(original.createReadStream()) as ReadableStream)
  }

  const [, width, format] = /^(\d+)\.(avif|webp)$/.exec(file) ?? []
  if (!width || !format || !media.variants.includes(Number(width))) return missing()
  const stream = bucket.file(`media/${id}/${width}.${format}`).createReadStream()
  return new Response(Readable.toWeb(stream) as ReadableStream, {
    headers: {
      'Content-Type': TYPES[format] as string,
      // Private photos stay in the browser's own cache. A day limits how long a withdrawn one lingers.
      'Cache-Control': 'private, max-age=86400',
    },
  })
}
