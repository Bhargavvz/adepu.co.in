import type { APIRoute, GetStaticPaths } from 'astro'
import sharp from 'sharp'
import { iconSvg } from '@/lib/icon-art'
import { FESTIVALS } from '@/shared/schemas'

export const prerender = true

const PNG: Record<string, { size: number; room: number }> = {
  'icon-192.png': { size: 192, room: 40 },
  'icon-512.png': { size: 512, room: 40 },
  // Phones may crop a maskable icon to a circle, so the tree keeps to the middle.
  'maskable-512.png': { size: 512, room: 190 },
  'apple-touch.png': { size: 180, room: 70 },
}

export const getStaticPaths = (() =>
  ['favicon.svg', ...FESTIVALS.map((f) => `favicon-${f}.svg`), ...Object.keys(PNG)].map((name) => ({
    params: { name },
  }))) satisfies GetStaticPaths

export const GET: APIRoute = async ({ params }) => {
  const name = params.name as string
  const png = PNG[name]
  if (png) {
    const image = await sharp(Buffer.from(iconSvg(png)))
      .png()
      .toBuffer()
    return new Response(new Uint8Array(image), { headers: { 'Content-Type': 'image/png' } })
  }
  const festival = /^favicon-(\w+)\.svg$/.exec(name)?.[1]
  return new Response(iconSvg(festival ? { festival } : {}), { headers: { 'Content-Type': 'image/svg+xml' } })
}
