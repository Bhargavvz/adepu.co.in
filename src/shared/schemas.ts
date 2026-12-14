import { z } from 'zod'
import { ROLES } from './roles'

// One definition of valid data, shared by the site, the admin forms and Cloud Functions.

const text = (max: number) => z.string().trim().max(max)
const required = (max: number) => text(max).min(1, 'Required')
const id = z.string().regex(/^[A-Za-z0-9_-]{1,128}$/)
const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Lower-case letters, numbers and hyphens only')
const order = z.number().int().min(0).default(0)

/** YYYY-MM-DD, or --MM-DD when the family knows the day but not the year. */
export const familyDate = z
  .string()
  .regex(
    /^(?:\d{4}|-)-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])$/,
    'Use YYYY-MM-DD, or --MM-DD without a year',
  )
const fullDate = z.iso.date()

export const visibility = z.enum(['public', 'family', 'private'])
export type Visibility = z.infer<typeof visibility>

export const photo = z.object({
  path: z.string().regex(/^media\/[A-Za-z0-9_-]+$/),
  blurhash: text(100),
  w: z.number().int().positive(),
  h: z.number().int().positive(),
})
export type Photo = z.infer<typeof photo>
const cover = photo.nullable().default(null)

/** Tiptap JSON. Rendering escapes everything, so only the shape is checked here. */
export const richText = z
  .looseObject({ type: z.literal('doc'), content: z.array(z.looseObject({ type: z.string() })).optional() })
  .refine((doc) => JSON.stringify(doc).length < 400_000, 'This text is too long')
  .nullable()
  .default(null)
export type RichText = z.infer<typeof richText>

export const FESTIVALS = ['sankranti', 'ugadi', 'dasara', 'diwali'] as const
export const ALBUM_CATEGORIES = ['weddings', 'festivals', 'childhood', 'gatherings', 'milestones'] as const
export const ERAS = ['1975', '1990s', '2000s', '2010s', 'today'] as const

const member = z
  .object({
    slug,
    fullName: required(120),
    displayName: required(60),
    teluguName: text(120).default(''),
    gender: z.enum(['male', 'female']),
    generation: z.union([z.literal(1), z.literal(2), z.literal(3)]),
    branchId: id.nullable().default(null),
    roleLabel: text(80).default(''),
    bio: text(5000).default(''),
    birthDate: familyDate.nullable().default(null),
    deathDate: familyDate.nullable().default(null),
    photo: cover,
    education: text(300).default(''),
    profession: text(300).default(''),
    city: text(120).default(''),
    achievementsCount: z.number().int().min(0).default(0),
    kolamSeed: text(80).default(''),
    visibility: visibility.default('family'),
    order,
  })
  .refine((m) => m.generation !== 3 || m.visibility !== 'public', {
    path: ['visibility'],
    message: 'The grandchildren’s generation can never be public',
  })

/** The fields people may change on their own profile. */
export const ownProfile = z.object({
  teluguName: text(120),
  bio: text(5000),
  birthDate: familyDate.nullable(),
  education: text(300),
  profession: text(300),
  city: text(120),
  visibility: z.enum(['family', 'private']),
})

const relationship = z
  .object({
    from: id,
    to: id,
    type: z.enum(['parentOf', 'spouseOf']),
    since: familyDate.nullable().default(null),
  })
  .refine((r) => r.from !== r.to, { path: ['to'], message: 'Pick two different people' })

const branch = z.object({
  slug,
  name: required(80),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  founderId: id,
  spouseId: id.nullable().default(null),
  order,
})

const event = z.object({
  title: required(160),
  type: z.enum(['birthday', 'anniversary', 'festival', 'reunion', 'other']),
  date: familyDate,
  recursYearly: z.boolean().default(false),
  memberIds: z.array(id).max(60).default([]),
  description: text(3000).default(''),
  cover,
  rsvpEnabled: z.boolean().default(false),
  visibility: visibility.default('family'),
})

const festivalDate = z.object({
  festival: z.enum(FESTIVALS),
  year: z.number().int().min(2020).max(2100),
  date: fullDate,
  theme: z.enum(FESTIVALS),
})

const album = z.object({
  title: required(120),
  slug,
  category: z.enum(ALBUM_CATEGORIES),
  cover,
  order,
  visibility: visibility.default('family'),
})

export const IMAGE_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
  'image/heic',
  'image/heif',
] as const
export const VIDEO_TYPES = ['video/mp4', 'video/quicktime', 'video/webm'] as const
export const MAX_IMAGE_BYTES = 25 * 1024 * 1024
export const MAX_VIDEO_BYTES = 200 * 1024 * 1024

const media = z.object({
  albumId: id.nullable().default(null),
  type: z.enum(['image', 'video']),
  path: text(300).default(''),
  /** Widths that exist in both AVIF and WebP. Empty until processing finishes. */
  variants: z.array(z.number().int().positive()).default([]),
  processing: z.enum(['waiting', 'ready', 'failed']).default('waiting'),
  blurhash: text(100).default(''),
  w: z.number().int().min(0).default(0),
  h: z.number().int().min(0).default(0),
  takenAt: fullDate.nullable().default(null),
  caption: text(500).default(''),
  alt: text(300).default(''),
  uploadedBy: text(128).default(''),
  status: z.enum(['pending', 'approved', 'rejected']).default('pending'),
  reviewNote: text(500).default(''),
  visibility: visibility.default('family'),
  order,
})

const mediaTag = z.object({ mediaId: id, memberId: id })

const storyFields = z.object({
  slug,
  title: required(160),
  excerpt: text(400).default(''),
  body: richText,
  era: z.enum(ERAS),
  category: text(60).default(''),
  authorId: text(128).default(''),
  cover,
  marginNote: text(200).default(''),
  status: z.enum(['draft', 'scheduled', 'published', 'pending']).default('draft'),
  reviewNote: text(500).default(''),
  publishAt: z.iso.datetime({ offset: true }).nullable().default(null),
  visibility: visibility.default('family'),
})

const story = storyFields.refine((s) => s.status !== 'scheduled' || s.publishAt, {
  path: ['publishAt'],
  message: 'Choose when to publish',
})

const achievement = z.object({
  title: required(160),
  memberId: id,
  year: z.number().int().min(1900).max(2100).nullable().default(null),
  category: z.enum(['education', 'work', 'award', 'sport', 'arts', 'other']),
  description: text(1000).default(''),
  proof: cover,
  visibility: visibility.default('family'),
})

const recipe = z.object({
  slug,
  title: required(160),
  teluguTitle: text(160).default(''),
  by: id.nullable().default(null),
  festival: z.enum(FESTIVALS).nullable().default(null),
  serves: text(60).default(''),
  ingredients: text(4000).default(''),
  method: richText,
  cover,
  visibility: visibility.default('family'),
})

const archiveItem = z.object({
  title: required(160),
  dateLabel: text(40).default(''),
  kind: z.enum(['document', 'photo', 'letter', 'book', 'certificate', 'album']),
  description: text(2000).default(''),
  scans: z.array(photo).max(60).default([]),
  order,
  visibility: z.enum(['admin', 'family']).default('admin'),
})

const timeCapsule = z.object({
  title: required(160),
  unlockYear: z.number().int().min(2026).max(2200),
  state: z.enum(['empty', 'sealed', 'open']).default('empty'),
  sealedBy: text(128).default(''),
  sealedAt: z.string().nullable().default(null),
  /** Only filled once the capsule opens. Until then the text lives in capsuleSecrets. */
  body: text(20_000).default(''),
  visibility: visibility.default('family'),
})

const quizQuestion = z
  .object({
    question: required(300),
    options: z.array(required(120)).min(2).max(6),
    answer: z.number().int().min(0),
    order,
  })
  .refine((q) => q.answer < q.options.length, { path: ['answer'], message: 'Pick one of the options' })

const poll = z
  .object({
    question: required(300),
    options: z.array(required(120)).max(30).default([]),
    state: z.enum(['draft', 'open', 'closed']).default('draft'),
    order,
  })
  .refine((p) => p.state === 'draft' || p.options.length >= 2, {
    path: ['options'],
    message: 'Add at least two options before opening the poll',
  })

const wish = z.object({
  message: required(500),
  forMemberId: id.nullable().default(null),
  authorId: text(128).default(''),
  authorName: text(120).default(''),
  status: z.enum(['pending', 'approved', 'rejected']).default('pending'),
  reviewNote: text(500).default(''),
})

const invite = z.object({
  email: z.email().toLowerCase(),
  role: z.enum(ROLES).exclude(['owner']),
  memberId: id.nullable().default(null),
  state: z.enum(['invited', 'joined', 'revoked']).default('invited'),
  lastSignInAt: z.string().nullable().default(null),
})

export const siteSettings = z.object({
  title: required(80).default('The Adepu Family'),
  description: text(200).default('The Adepu family of Hyderabad, Telangana, since 1975.'),
  maintenance: z.boolean().default(false),
  /** Shown when a public page is shared. Empty means the drawn card with the kolam. */
  shareImage: photo.nullable().default(null),
  hero: photo.nullable().default(null),
  grandparentsPhoto: photo.nullable().default(null),
  featuredStoryId: id.nullable().default(null),
  banner: text(200).default(''),
  /** auto follows festivalDates. */
  festivalTheme: z.enum(['auto', 'off', ...FESTIVALS]).default('auto'),
})
export type SiteSettings = z.infer<typeof siteSettings>

export const EMAIL_TEMPLATES = ['invite', 'birthday', 'anniversary', 'review'] as const
export type EmailTemplate = (typeof EMAIL_TEMPLATES)[number]
export const emailSettings = z.record(
  z.enum(EMAIL_TEMPLATES),
  z.object({ subject: required(160), body: required(4000) }),
)
export type EmailSettings = z.infer<typeof emailSettings>

export const schemas = {
  members: member,
  relationships: relationship,
  branches: branch,
  events: event,
  festivalDates: festivalDate,
  albums: album,
  media,
  mediaTags: mediaTag,
  stories: story,
  achievements: achievement,
  recipes: recipe,
  archiveItems: archiveItem,
  timeCapsules: timeCapsule,
  quizQuestions: quizQuestion,
  polls: poll,
  wishes: wish,
  invites: invite,
} as const

export type Collection = keyof typeof schemas
export const COLLECTIONS = Object.keys(schemas) as [Collection, ...Collection[]]

export interface Meta {
  id: string
  createdAt: string
  updatedAt: string
  updatedBy: string
  deletedAt: string | null
}
export type Data<C extends Collection> = z.output<(typeof schemas)[C]>
export type Doc<C extends Collection> = Data<C> & Meta
export type Member = Doc<'members'>
export type Relationship = Doc<'relationships'>
