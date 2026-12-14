import type { APIRoute } from 'astro'

export const GET: APIRoute = async ({ session }) => {
  const token = crypto.randomUUID()
  session?.set('csrf', token)
  return Response.json({ token }, { headers: { 'Cache-Control': 'no-store' } })
}
