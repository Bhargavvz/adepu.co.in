import { z } from 'zod'

const ownerEmails = z.array(z.email()).min(1)

/** Parses OWNER_EMAILS. Throws rather than skip a bad entry, so a typo cannot lock an owner out unnoticed. */
export function parseOwnerEmails(raw: string | undefined): string[] {
  const entries = (raw ?? '')
    .split(',')
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean)
  const result = ownerEmails.safeParse([...new Set(entries)])
  if (!result.success) {
    throw new Error('OWNER_EMAILS must be a comma-separated list of at least one valid email address.')
  }
  return result.data
}
