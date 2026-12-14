import { describe, expect, it } from 'vitest'
import { richTextToHtml, richTextToPlain } from '@/lib/rich-text'
import { roleFor } from '@/shared/access'
import { toCsv } from '@/shared/csv'
import { daysBetween, formatFamilyDate, inYear, nextOccurrence, today } from '@/shared/dates'
import { kolam } from '@/shared/kolam'
import { canSee } from '@/shared/permissions'
import { ROLES, type Role, type Viewer } from '@/shared/roles'
import { type Collection, schemas } from '@/shared/schemas'
import { seed } from '@/shared/seed-data'

const viewer = (role: Role, uid = 'someone', memberId: string | null = null): Viewer => ({
  uid,
  role,
  memberId,
  email: `${uid}@example.com`,
  authTime: 0,
})

describe('seed data', () => {
  it('is valid, has 23 people and shows nobody to the public', () => {
    for (const [name, docs] of Object.entries(seed)) {
      for (const [id, doc] of Object.entries(docs)) {
        const parsed = schemas[name as Collection].safeParse(doc)
        expect(parsed.success, `${name}/${id}`).toBe(true)
        expect(canSee(null, name as Collection, parsed.data as never), `${name}/${id}`).toBe(false)
      }
    }
    expect(Object.keys(seed.members)).toHaveLength(23)
  })
})

describe('kolam', () => {
  it('gives every member their own closed pattern, the same each time', () => {
    const patterns = Object.keys(seed.members).map((id) => kolam(id))
    expect(new Set(patterns.map((p) => p.loops.join())).size).toBe(23)
    expect(patterns).toEqual(Object.keys(seed.members).map((id) => kolam(id)))
    for (const loop of patterns.flatMap((p) => p.loops)) {
      const points = loop.match(/-?[\d.]+ -?[\d.]+(?=C|Z)/g) ?? []
      expect(points[0]).toBe(points.at(-1))
    }
  })
})

describe('family dates', () => {
  it('uses the day in Hyderabad', () => expect(today(new Date('2026-06-14T19:00:00Z'))).toBe('2026-06-15'))
  it('moves 29 February outside leap years', () => {
    expect(inYear('--02-29', 2027)).toBe('2027-02-28')
    expect(inYear('1996-02-29', 2028)).toBe('2028-02-29')
  })
  it('finds the next time a date comes round', () => {
    expect(nextOccurrence('--05-15', '2026-05-15')).toBe('2026-05-15')
    expect(nextOccurrence('--05-15', '2026-05-16')).toBe('2027-05-15')
    expect(daysBetween('2026-12-31', '2027-01-01')).toBe(1)
  })
  it('leaves out a year nobody knows', () => {
    expect(formatFamilyDate('--06-15')).toBe('15 June')
    expect(formatFamilyDate('1975-05-15')).toBe('15 May 1975')
  })
})

describe('who sees what', () => {
  const see = (who: Viewer | null, collection: Collection, doc: object) =>
    canSee(who, collection, doc as never)
  it('never shows a grandchild to the public, even if the data says so', () => {
    expect(see(null, 'members', { generation: 3, visibility: 'public' })).toBe(false)
    expect(see(null, 'members', { generation: 2, visibility: 'public' })).toBe(true)
    expect(
      schemas.members.safeParse({ ...seed.members['adepu-neeharika'], visibility: 'public' }).success,
    ).toBe(false)
  })
  it('keeps private things with admins and the person themselves', () => {
    const doc = { id: 'me', visibility: 'private' }
    expect(see(viewer('member'), 'members', doc)).toBe(false)
    expect(see(viewer('editor'), 'members', doc)).toBe(false)
    expect(see(viewer('admin'), 'members', doc)).toBe(true)
    expect(see(viewer('member', 'x', 'me'), 'members', doc)).toBe(true)
  })
  it('hides what waits for approval, except from its author and editors', () => {
    const doc = { status: 'pending', uploadedBy: 'a', visibility: 'family' }
    expect(see(viewer('member', 'b'), 'media', doc)).toBe(false)
    expect(see(viewer('member', 'a'), 'media', doc)).toBe(true)
    expect(see(viewer('editor', 'b'), 'media', doc)).toBe(true)
  })
  it('publishes a scheduled story on time', () => {
    const doc = { status: 'scheduled', publishAt: '2026-05-15T00:00:00Z', visibility: 'family' }
    const member = viewer('member')
    expect(canSee(member, 'stories', doc, new Date('2026-05-14T23:59:00Z'))).toBe(false)
    expect(canSee(member, 'stories', doc, new Date('2026-05-15T00:00:00Z'))).toBe(true)
  })
  it('hides everything in the trash from everyone', () => {
    for (const role of ROLES)
      expect(see(viewer(role), 'albums', { deletedAt: 'x', visibility: 'public' })).toBe(false)
  })
})

describe('which role a page needs', () => {
  it.each([
    ['/', null],
    ['/about', null],
    ['/stories/how-it-all-began', null],
    ['/og/home.png', null],
    ['/home', 'member'],
    ['/members/adepu-laxmi', 'member'],
    ['/api/search.json', 'member'],
    ['/a-page-someone-adds-later', 'member'],
    ['/admin', 'editor'],
    ['/admin/stories', 'editor'],
    ['/admin/invites', 'admin'],
    ['/admin/settings', 'admin'],
    ['/admin/backups', 'owner'],
    ['/api/admin/export', 'owner'],
    ['/styleguide', 'owner'],
  ])('%s needs %s', (path, role) => expect(roleFor(path)).toBe(role))
})

describe('rich text', () => {
  const doc = (...content: object[]) => ({ type: 'doc' as const, content: content as never })
  const text = (value: string, marks: object[] = []) => ({
    type: 'paragraph',
    content: [{ type: 'text', text: value, marks }],
  })
  it('escapes everything and drops dangerous links and images', () => {
    const html = richTextToHtml(
      doc(
        text('<script>alert(1)</script>'),
        text('x', [{ type: 'link', attrs: { href: 'javascript:alert(1)' } }]),
        text('y', [{ type: 'link', attrs: { href: '//evil.example' } }]),
        { type: 'image', attrs: { path: 'https://evil.example/a.png' } },
        { type: 'iframe', attrs: { src: 'https://evil.example' }, content: [{ type: 'text', text: 'kept' }] },
      ),
    )
    expect(html).not.toMatch(/<script|javascript:|evil|<iframe/)
    expect(html).toContain('kept')
  })
  it('reads as plain text', () => expect(richTextToPlain(doc(text('One'), text('Two')))).toBe('One\nTwo'))
})

describe('CSV', () => {
  it('quotes cells and defuses formulas', () => {
    expect(
      toCsv([
        { a: 'x"y', b: '=1+1' },
        { a: null, c: ['z'] },
      ]),
    ).toBe('"a","b","c"\r\n"x""y","\'=1+1",""\r\n"","","[""z""]"')
  })
})

describe('forms', () => {
  const story = { slug: 'a', title: 'A', era: 'today' }
  it('needs a time for a scheduled story', () => {
    expect(schemas.stories.safeParse({ ...story, status: 'scheduled' }).success).toBe(false)
    expect(
      schemas.stories.safeParse({ ...story, status: 'scheduled', publishAt: '2027-01-01T00:00:00Z' }).success,
    ).toBe(true)
  })
  it('never lets an invite make an owner', () => {
    expect(schemas.invites.safeParse({ email: 'a@example.com', role: 'owner' }).success).toBe(false)
  })
  it('needs two choices before a poll opens', () => {
    expect(schemas.polls.safeParse({ question: 'Q', options: ['one'], state: 'open' }).success).toBe(false)
    expect(schemas.polls.safeParse({ question: 'Q', options: ['one'], state: 'draft' }).success).toBe(true)
  })
})
