export const TIME_ZONE = 'Asia/Kolkata'

/** Today in Hyderabad as YYYY-MM-DD, wherever the server runs. */
export const today = (now = new Date()): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE }).format(now)

export const addDays = (date: string, days: number): string => {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

export const daysBetween = (from: string, to: string): number =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000)

export function parseFamilyDate(value: string): { year: number | null; month: number; day: number } {
  const monthDay = value.slice(-5)
  return {
    year: value.startsWith('--') ? null : Number(value.slice(0, 4)),
    month: Number(monthDay.slice(0, 2)),
    day: Number(monthDay.slice(3)),
  }
}

const isLeap = (year: number) => (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0

/** The day a yearly date falls on in a given year. 29 February moves to the 28th outside leap years. */
export function inYear(value: string, year: number): string {
  const monthDay = value.slice(-5)
  return `${year}-${monthDay === '02-29' && !isLeap(year) ? '02-28' : monthDay}`
}

/** The next time a yearly date comes round, counting today. */
export function nextOccurrence(value: string, from = today()): string {
  const year = Number(from.slice(0, 4))
  const thisYear = inYear(value, year)
  return thisYear >= from ? thisYear : inYear(value, year + 1)
}

export function formatFamilyDate(value: string, locale: 'en' | 'te' = 'en'): string {
  const { year, month, day } = parseFamilyDate(value)
  return new Intl.DateTimeFormat(locale === 'te' ? 'te-IN' : 'en-IN', {
    day: 'numeric',
    month: 'long',
    ...(year ? { year: 'numeric' } : {}),
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year ?? 2000, month - 1, day)))
}
