import { daysBetween, inYear, nextOccurrence, parseFamilyDate, today } from '@/shared/dates'
import type { Viewer } from '@/shared/roles'
import type { Photo, SiteSettings } from '@/shared/schemas'
import { list } from './repo'

export interface Occasion {
  id: string
  kind: 'birthday' | 'anniversary' | 'festival' | 'reunion' | 'other'
  title: string
  /** The exact day, in the year being looked at. */
  date: string
  daysAway: number
  memberIds: string[]
  /** How many years, when the family knows the starting year. */
  years: number | null
  description: string
  cover: Photo | null
  rsvp: boolean
  /** The events document behind it, when there is one. */
  eventId: string | null
}

interface Dated extends Omit<Occasion, 'date' | 'daysAway' | 'years'> {
  source: string
  yearly: boolean
}

async function dated(viewer: Viewer | null): Promise<Dated[]> {
  const [members, events, festivals] = await Promise.all([
    list(viewer, 'members'),
    list(viewer, 'events'),
    list(viewer, 'festivalDates'),
  ])
  const plain = { description: '', cover: null, rsvp: false, eventId: null }
  return [
    ...members.flatMap((m): Dated[] =>
      m.birthDate && !m.deathDate
        ? [
            {
              ...plain,
              id: `birthday-${m.id}`,
              kind: 'birthday',
              title: `${m.displayName}’s birthday`,
              source: m.birthDate,
              yearly: true,
              memberIds: [m.id],
            },
          ]
        : [],
    ),
    ...events.map(
      (e): Dated => ({
        id: e.id,
        kind: e.type,
        title: e.title,
        source: e.date,
        yearly: e.recursYearly || e.date.startsWith('--'),
        memberIds: e.memberIds,
        description: e.description,
        cover: e.cover,
        rsvp: e.rsvpEnabled,
        eventId: e.id,
      }),
    ),
    ...festivals.map(
      (f): Dated => ({
        ...plain,
        id: `festival-${f.id}`,
        kind: 'festival',
        title: f.festival.charAt(0).toUpperCase() + f.festival.slice(1),
        source: f.date,
        yearly: false,
        memberIds: [],
      }),
    ),
  ]
}

function on({ source, yearly: _, ...rest }: Dated, date: string): Occasion {
  const { year } = parseFamilyDate(source)
  const years = year === null ? 0 : Number(date.slice(0, 4)) - year
  return { ...rest, date, years: years > 0 ? years : null, daysAway: daysBetween(today(), date) }
}

const byDate = (a: Occasion, b: Occasion) => a.date.localeCompare(b.date)

export async function upcoming(viewer: Viewer | null, days = 365): Promise<Occasion[]> {
  return (await dated(viewer))
    .map((item) => on(item, item.yearly ? nextOccurrence(item.source) : item.source))
    .filter((item) => item.daysAway >= 0 && item.daysAway <= days)
    .sort(byDate)
}

/** month is YYYY-MM. */
export async function inMonth(viewer: Viewer | null, month: string): Promise<Occasion[]> {
  const year = Number(month.slice(0, 4))
  return (await dated(viewer))
    .map((item) => on(item, item.yearly ? inYear(item.source, year) : item.source))
    .filter((item) => item.date.startsWith(month))
    .sort(byDate)
}

/** The festival skin runs from three days before the festival to the day after. */
export async function currentFestival(viewer: Viewer | null, settings: SiteSettings | null) {
  const choice = settings?.festivalTheme ?? 'auto'
  if (choice === 'off') return null
  if (choice !== 'auto') return choice
  const now = today()
  const match = (await list(viewer, 'festivalDates')).find((f) => {
    const away = daysBetween(now, f.date)
    return away <= 3 && away >= -1
  })
  return match?.theme ?? null
}
