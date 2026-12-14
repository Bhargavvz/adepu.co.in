import type { APIRoute } from 'astro'
import { auth } from '@/server/firebase'

/** Lets a signed-in browser talk to Storage for uploads. The rules see the same role as the site does. */
export const GET: APIRoute = async ({ locals }) => {
  if (!locals.viewer) return new Response(null, { status: 401 })
  const { uid, role, memberId } = locals.viewer
  const token = await auth.createCustomToken(uid, { role, memberId })
  return Response.json({ token }, { headers: { 'Cache-Control': 'no-store' } })
}
