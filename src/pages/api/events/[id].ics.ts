import type { APIRoute } from 'astro'
import { inMonth } from '@/server/calendar'
import { addDays } from '@/shared/dates'

const escapeText = (text: string) => text.replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n')
const compact = (date: string) => date.replaceAll('-', '')

/** Lines longer than 75 bytes must be folded, and Telugu letters take three bytes each. */
function fold(line: string): string {
  let out = ''
  let size = 0
  for (const char of line) {
    const bytes = Buffer.byteLength(char)
    if (size + bytes > 73) {
      out += '\r\n '
      size = 1
    }
    out += char
    size += bytes
  }
  return out
}

export const GET: APIRoute = async ({ params, url, locals }) => {
  const date = url.searchParams.get('date') ?? ''
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return new Response('Not found', { status: 404 })
  const item = (await inMonth(locals.viewer, date.slice(0, 7))).find(
    (o) => o.id === params.id && o.date === date,
  )
  if (!item) return new Response('Not found', { status: 404 })

  const yearly = item.kind === 'birthday' || item.kind === 'anniversary'
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//adepu.co.in//Family//EN',
    'BEGIN:VEVENT',
    `UID:${item.id}-${date}@adepu.co.in`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, '')}`,
    `DTSTART;VALUE=DATE:${compact(date)}`,
    `DTEND;VALUE=DATE:${compact(addDays(date, 1))}`,
    `SUMMARY:${escapeText(item.title)}`,
    ...(item.description ? [`DESCRIPTION:${escapeText(item.description)}`] : []),
    ...(yearly ? ['RRULE:FREQ=YEARLY'] : []),
    'END:VEVENT',
    'END:VCALENDAR',
  ]
  return new Response(`${lines.map(fold).join('\r\n')}\r\n`, {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': 'attachment; filename="adepu-event.ics"',
    },
  })
}
