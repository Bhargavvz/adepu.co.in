import type { APIRoute } from 'astro'
import { db } from '@/server/firebase'
import { toDoc } from '@/server/repo'
import { toCsv } from '@/shared/csv'
import { COLLECTIONS, type Collection } from '@/shared/schemas'

// Middleware lets only owners in. Sealed capsule messages live in capsuleSecrets and are never exported.

const read = async (name: string) =>
  (await db.collection(name).get()).docs.map((doc) => toDoc<Record<string, unknown>>(doc))

const download = (body: string, type: string, file: string) =>
  new Response(body, {
    headers: {
      'Content-Type': `${type}; charset=utf-8`,
      'Content-Disposition': `attachment; filename="${file}"`,
      'Cache-Control': 'no-store',
    },
  })

export const GET: APIRoute = async ({ url }) => {
  const day = new Date().toISOString().slice(0, 10)
  const name = url.searchParams.get('collection')
  if (name) {
    if (!COLLECTIONS.includes(name as Collection)) return new Response('Unknown collection', { status: 400 })
    // The mark at the start tells Excel the file is UTF-8, which keeps Telugu names readable.
    return download(`﻿${toCsv(await read(name))}`, 'text/csv', `adepu-${name}-${day}.csv`)
  }
  const names = [...COLLECTIONS, 'settings', 'rsvps', 'pollVotes']
  const all = Object.fromEntries(
    await Promise.all(names.map(async (each) => [each, await read(each)] as const)),
  )
  return download(JSON.stringify(all, null, 2), 'application/json', `adepu-${day}.json`)
}
