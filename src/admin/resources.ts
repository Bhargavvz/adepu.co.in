import { formatFamilyDate } from '@/shared/dates'
import { ALBUM_CATEGORIES, type Collection, ERAS, FESTIVALS } from '@/shared/schemas'

type Kind =
  | 'text'
  | 'telugu'
  | 'textarea'
  | 'number'
  | 'toggle'
  | 'select'
  /** Picks one line of the entry's own "options" field, saved as its position. */
  | 'choice'
  | 'familyDate'
  | 'date'
  | 'datetime'
  | 'member'
  | 'members'
  | 'branch'
  | 'album'
  | 'photo'
  | 'photos'
  | 'rich'
  | 'lines'
  | 'color'

export interface FieldDef {
  name: string
  label: string
  kind: Kind
  hint?: string
  options?: readonly (string | { value: string; label: string })[]
  /** The chosen value is saved as a number. */
  numeric?: boolean
  /** An empty choice is saved as null. */
  optional?: boolean
  /** Fills itself from this field while the entry is new. */
  slugOf?: string
}

type Row = Record<string, unknown> & { id: string }
export interface ColumnDef {
  name: string
  label: string
  show?: (row: Row) => string
}

export interface Resource {
  collection: Collection
  title: string
  one: string
  fields: FieldDef[]
  columns: ColumnDef[]
  defaults: Record<string, unknown>
  /** Rows can be dragged into order. */
  sortable?: boolean
  /** Saves by itself while this holds. */
  autosaveWhen?: (values: Record<string, unknown>) => boolean
}

const VISIBILITY: FieldDef = {
  name: 'visibility',
  label: 'Who can see it',
  kind: 'select',
  options: [
    { value: 'family', label: 'The family' },
    { value: 'public', label: 'Everyone, on the open web' },
    { value: 'private', label: 'Admins only' },
  ],
}
const SLUG = (of: string): FieldDef => ({ name: 'slug', label: 'Web address', kind: 'text', slugOf: of })
const date = (row: Row) => (typeof row.date === 'string' ? formatFamilyDate(row.date) : '')

export const RESOURCES = {
  members: {
    collection: 'members',
    title: 'Members',
    one: 'member',
    sortable: true,
    columns: [
      { name: 'fullName', label: 'Name' },
      { name: 'generation', label: 'Generation' },
      { name: 'roleLabel', label: 'Role' },
      {
        name: 'birthDate',
        label: 'Birthday',
        show: (r) => (r.birthDate ? formatFamilyDate(String(r.birthDate)) : 'Missing'),
      },
      { name: 'visibility', label: 'Seen by' },
    ],
    defaults: {
      gender: 'female',
      generation: 3,
      branchId: null,
      visibility: 'family',
      city: 'Hyderabad',
      photo: null,
      birthDate: null,
      deathDate: null,
    },
    fields: [
      { name: 'fullName', label: 'Full name', kind: 'text' },
      { name: 'displayName', label: 'Everyday name', kind: 'text' },
      { name: 'teluguName', label: 'Name in Telugu', kind: 'telugu' },
      SLUG('fullName'),
      { name: 'photo', label: 'Photo', kind: 'photo' },
      {
        name: 'gender',
        label: 'Gender',
        kind: 'select',
        options: ['female', 'male'],
        hint: 'Decides the Telugu kinship words.',
      },
      { name: 'generation', label: 'Generation', kind: 'select', options: ['1', '2', '3'], numeric: true },
      { name: 'branchId', label: 'Branch', kind: 'branch', optional: true },
      { name: 'roleLabel', label: 'Role in the family', kind: 'text' },
      { name: 'birthDate', label: 'Birthday', kind: 'familyDate', optional: true },
      { name: 'deathDate', label: 'Died on', kind: 'familyDate', optional: true },
      { name: 'bio', label: 'About', kind: 'textarea' },
      { name: 'education', label: 'Studies', kind: 'text' },
      { name: 'profession', label: 'Work', kind: 'text' },
      { name: 'city', label: 'Lives in', kind: 'text' },
      { ...VISIBILITY, hint: 'Ask the person first. The third generation can never be public.' },
    ],
  },
  branches: {
    collection: 'branches',
    title: 'Branches',
    one: 'branch',
    sortable: true,
    columns: [
      { name: 'name', label: 'Name' },
      { name: 'color', label: 'Colour' },
    ],
    defaults: { color: '#7C5E3C', spouseId: null },
    fields: [
      { name: 'name', label: 'Name', kind: 'text' },
      SLUG('name'),
      { name: 'color', label: 'Colour', kind: 'color' },
      { name: 'founderId', label: 'Son or daughter', kind: 'member' },
      { name: 'spouseId', label: 'Husband or wife', kind: 'member', optional: true },
    ],
  },
  invites: {
    collection: 'invites',
    title: 'Invites and roles',
    one: 'invite',
    columns: [
      { name: 'email', label: 'Email' },
      { name: 'role', label: 'Role' },
      { name: 'state', label: 'State' },
      {
        name: 'lastSignInAt',
        label: 'Last sign-in',
        show: (r) => (r.lastSignInAt ? new Date(String(r.lastSignInAt)).toLocaleString('en-IN') : 'Never'),
      },
    ],
    defaults: { role: 'member', memberId: null },
    fields: [
      {
        name: 'email',
        label: 'Email address',
        kind: 'text',
        hint: 'Cannot be changed later. Delete the invite and make a new one.',
      },
      { name: 'memberId', label: 'Which person is this?', kind: 'member', optional: true },
      {
        name: 'role',
        label: 'Role',
        kind: 'select',
        options: [
          { value: 'member', label: 'Member: reads, uploads, votes' },
          { value: 'editor', label: 'Editor: also edits content and approves' },
          { value: 'admin', label: 'Admin: also manages people (owners only)' },
        ],
      },
    ],
  },
  events: {
    collection: 'events',
    title: 'Events',
    one: 'event',
    columns: [
      { name: 'title', label: 'Title' },
      { name: 'type', label: 'Type' },
      { name: 'date', label: 'Date', show: date },
      { name: 'visibility', label: 'Seen by' },
    ],
    defaults: {
      type: 'reunion',
      recursYearly: false,
      memberIds: [],
      rsvpEnabled: false,
      cover: null,
      visibility: 'family',
    },
    fields: [
      { name: 'title', label: 'Title', kind: 'text' },
      {
        name: 'type',
        label: 'Type',
        kind: 'select',
        options: ['anniversary', 'reunion', 'festival', 'birthday', 'other'],
        hint: 'Members’ birthdays appear by themselves.',
      },
      { name: 'date', label: 'Date', kind: 'familyDate' },
      { name: 'recursYearly', label: 'Comes round every year', kind: 'toggle' },
      { name: 'memberIds', label: 'People', kind: 'members' },
      { name: 'description', label: 'Description', kind: 'textarea' },
      { name: 'cover', label: 'Photo', kind: 'photo' },
      { name: 'rsvpEnabled', label: 'Ask who is coming', kind: 'toggle' },
      VISIBILITY,
    ],
  },
  festivalDates: {
    collection: 'festivalDates',
    title: 'Festival dates',
    one: 'festival date',
    columns: [
      { name: 'festival', label: 'Festival' },
      { name: 'year', label: 'Year' },
      { name: 'date', label: 'Date', show: date },
    ],
    defaults: { festival: 'sankranti', theme: 'sankranti', year: new Date().getFullYear() },
    fields: [
      { name: 'festival', label: 'Festival', kind: 'select', options: FESTIVALS },
      { name: 'year', label: 'Year', kind: 'number' },
      {
        name: 'date',
        label: 'Date',
        kind: 'date',
        hint: 'Take it from the panchangam. The date moves every year.',
      },
      { name: 'theme', label: 'Colours to use', kind: 'select', options: FESTIVALS },
    ],
  },
  albums: {
    collection: 'albums',
    title: 'Albums',
    one: 'album',
    sortable: true,
    columns: [
      { name: 'title', label: 'Title' },
      { name: 'category', label: 'Kind' },
      { name: 'visibility', label: 'Seen by' },
    ],
    defaults: { category: 'gatherings', cover: null, visibility: 'family' },
    fields: [
      { name: 'title', label: 'Title', kind: 'text' },
      SLUG('title'),
      { name: 'category', label: 'Kind', kind: 'select', options: ALBUM_CATEGORIES },
      { name: 'cover', label: 'Cover', kind: 'photo' },
      VISIBILITY,
    ],
  },
  stories: {
    collection: 'stories',
    title: 'Stories',
    one: 'story',
    autosaveWhen: (values) => values.status === 'draft',
    columns: [
      { name: 'title', label: 'Title' },
      { name: 'era', label: 'Chapter' },
      { name: 'status', label: 'Status' },
      { name: 'visibility', label: 'Seen by' },
    ],
    defaults: {
      era: 'today',
      status: 'draft',
      body: null,
      cover: null,
      publishAt: null,
      visibility: 'family',
    },
    fields: [
      { name: 'title', label: 'Title', kind: 'text' },
      SLUG('title'),
      { name: 'era', label: 'Chapter', kind: 'select', options: ERAS },
      { name: 'excerpt', label: 'Opening line', kind: 'textarea' },
      { name: 'body', label: 'Story', kind: 'rich' },
      { name: 'marginNote', label: 'Handwritten note in the margin', kind: 'text' },
      { name: 'cover', label: 'Cover', kind: 'photo' },
      {
        name: 'status',
        label: 'Status',
        kind: 'select',
        options: ['draft', 'scheduled', 'published', { value: 'pending', label: 'Waiting for approval' }],
      },
      { name: 'publishAt', label: 'Publish at (for scheduled)', kind: 'datetime', optional: true },
      VISIBILITY,
    ],
  },
  recipes: {
    collection: 'recipes',
    title: 'Recipes',
    one: 'recipe',
    autosaveWhen: (values) => values.visibility === 'private',
    columns: [
      { name: 'title', label: 'Title' },
      { name: 'festival', label: 'Festival' },
      { name: 'visibility', label: 'Seen by' },
    ],
    defaults: { by: null, festival: null, method: null, cover: null, visibility: 'private' },
    fields: [
      { name: 'title', label: 'Title', kind: 'text' },
      { name: 'teluguTitle', label: 'Title in Telugu', kind: 'telugu' },
      SLUG('title'),
      { name: 'by', label: 'Whose recipe', kind: 'member', optional: true },
      { name: 'festival', label: 'Festival', kind: 'select', options: FESTIVALS, optional: true },
      { name: 'serves', label: 'Serves', kind: 'text' },
      { name: 'ingredients', label: 'Ingredients, one on each line', kind: 'textarea' },
      { name: 'method', label: 'Method', kind: 'rich' },
      { name: 'cover', label: 'Photo', kind: 'photo' },
      { ...VISIBILITY, hint: 'Keep it on Admins only while you are still writing.' },
    ],
  },
  achievements: {
    collection: 'achievements',
    title: 'Achievements',
    one: 'achievement',
    columns: [
      { name: 'title', label: 'Title' },
      { name: 'memberId', label: 'Person' },
      { name: 'year', label: 'Year' },
      { name: 'category', label: 'Kind' },
    ],
    defaults: { year: null, category: 'education', proof: null, visibility: 'family' },
    fields: [
      { name: 'title', label: 'Title', kind: 'text' },
      { name: 'memberId', label: 'Person', kind: 'member' },
      { name: 'year', label: 'Year', kind: 'number', optional: true },
      {
        name: 'category',
        label: 'Kind',
        kind: 'select',
        options: ['education', 'work', 'award', 'sport', 'arts', 'other'],
      },
      { name: 'description', label: 'Description', kind: 'textarea' },
      { name: 'proof', label: 'Photo or certificate', kind: 'photo' },
      VISIBILITY,
    ],
  },
  archiveItems: {
    collection: 'archiveItems',
    title: 'Archive',
    one: 'archive item',
    sortable: true,
    columns: [
      { name: 'title', label: 'Title' },
      { name: 'dateLabel', label: 'Date' },
      { name: 'kind', label: 'Kind' },
      { name: 'visibility', label: 'Seen by' },
    ],
    defaults: { kind: 'document', scans: [], visibility: 'admin' },
    fields: [
      { name: 'title', label: 'Title', kind: 'text' },
      {
        name: 'dateLabel',
        label: 'Date on the label',
        kind: 'text',
        hint: 'As the family says it, such as 1985–2000.',
      },
      {
        name: 'kind',
        label: 'Kind',
        kind: 'select',
        options: ['document', 'photo', 'letter', 'book', 'certificate', 'album'],
      },
      { name: 'description', label: 'Description', kind: 'textarea' },
      { name: 'scans', label: 'Scans', kind: 'photos' },
      {
        name: 'visibility',
        label: 'Who can see it',
        kind: 'select',
        options: [
          { value: 'admin', label: 'Admins only' },
          { value: 'family', label: 'The family' },
        ],
        hint: 'Never add land records, ID papers, phone numbers or addresses.',
      },
    ],
  },
  quizQuestions: {
    collection: 'quizQuestions',
    title: 'Quiz',
    one: 'question',
    sortable: true,
    columns: [
      { name: 'question', label: 'Question' },
      {
        name: 'answer',
        label: 'Answer',
        show: (r) => String((r.options as string[])[Number(r.answer)] ?? ''),
      },
    ],
    defaults: { options: [], answer: 0 },
    fields: [
      { name: 'question', label: 'Question', kind: 'text' },
      { name: 'options', label: 'Choices, one on each line', kind: 'lines' },
      { name: 'answer', label: 'The right choice', kind: 'choice' },
    ],
  },
  polls: {
    collection: 'polls',
    title: 'Polls',
    one: 'poll',
    sortable: true,
    columns: [
      { name: 'question', label: 'Question' },
      { name: 'state', label: 'State' },
    ],
    defaults: { options: [], state: 'draft' },
    fields: [
      { name: 'question', label: 'Question', kind: 'text' },
      {
        name: 'options',
        label: 'Choices, one on each line',
        kind: 'lines',
        hint: 'Do not reorder them once people have voted. Votes are stored by position.',
      },
      { name: 'state', label: 'State', kind: 'select', options: ['draft', 'open', 'closed'] },
    ],
  },
  timeCapsules: {
    collection: 'timeCapsules',
    title: 'Time capsules',
    one: 'capsule',
    columns: [
      { name: 'title', label: 'Title' },
      { name: 'unlockYear', label: 'Opens' },
      { name: 'state', label: 'State' },
    ],
    defaults: { unlockYear: new Date().getFullYear() + 5, visibility: 'family' },
    fields: [
      { name: 'title', label: 'Title', kind: 'text' },
      { name: 'unlockYear', label: 'Year it opens', kind: 'number' },
      VISIBILITY,
    ],
  },
} satisfies Partial<Record<Collection, Resource>>
export type ResourceName = keyof typeof RESOURCES

export const MEDIA_FIELDS: FieldDef[] = [
  { name: 'caption', label: 'Caption', kind: 'text' },
  { name: 'alt', label: 'Description for people who cannot see it', kind: 'textarea' },
  { name: 'albumId', label: 'Album', kind: 'album', optional: true },
  { name: 'takenAt', label: 'Taken on', kind: 'date', optional: true },
  { ...VISIBILITY, hint: 'A photo with a grandchild tagged in it can never be public.' },
]
