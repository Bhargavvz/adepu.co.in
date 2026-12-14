import type { z } from 'zod'
import type { Collection, schemas } from './schemas'

// Only facts the family has given. Anything unknown stays empty, and the site shows "Add bio" and the like.

type Input<C extends Collection> = z.input<(typeof schemas)[C]>
type Seed = { [C in Collection]?: Record<string, Input<C>> }

type Person = [
  id: string,
  fullName: string,
  displayName: string,
  gender: 'male' | 'female',
  roleLabel: string,
  extra?: Partial<Input<'members'>>,
]

const people = (generation: 1 | 2 | 3, branchId: string | null, list: Person[]) =>
  list.map(([id, fullName, displayName, gender, roleLabel, extra]) => ({
    id,
    data: {
      slug: id,
      fullName,
      displayName,
      gender,
      roleLabel,
      generation,
      branchId,
      city: 'Hyderabad',
      ...extra,
    },
  }))

// Listed in birth order inside each family: `order` decides who is the elder brother or sister.
const all = [
  ...people(1, null, [
    ['adepu-bixapathi', 'Adepu Bixapathi', 'Bixapathi', 'male', 'Patriarch'],
    ['adepu-laxmi', 'Adepu Laxmi', 'Laxmi', 'female', 'Matriarch'],
  ]),
  ...people(2, 'mallikarjun', [
    ['adepu-venkata-mallikarjun', 'Adepu Venkata Mallikarjun', 'Mallikarjun', 'male', '1st son'],
    ['adepu-madhavi', 'Adepu Madhavi', 'Madhavi', 'female', ''],
  ]),
  ...people(3, 'mallikarjun', [
    [
      'adepu-neeharika',
      'Dr. Adepu Neeharika',
      'Neeharika',
      'female',
      '',
      { birthDate: '--07-20', education: 'MBBS', profession: 'Doctor' },
    ],
    [
      'adepu-shiva-bhargava-nishanth',
      'Adepu Shiva Bhargava Nishanth',
      'Nishanth',
      'male',
      '',
      { birthDate: '--08-10' },
    ],
  ]),
  ...people(2, 'jaya', [
    ['pasunooti-jaya', 'Pasunooti Jaya', 'Jaya', 'female', '2nd daughter'],
    ['pasunooti-sadhanandam', 'Pasunooti Sadhanandam', 'Sadhanandam', 'male', ''],
  ]),
  ...people(3, 'jaya', [
    ['pasunooti-sandeep', 'Pasunooti Sandeep', 'Sandeep', 'male', ''],
    ['bavitha', 'Bavitha', 'Bavitha', 'female', ''],
    ['pranitha', 'Pranitha', 'Pranitha', 'female', ''],
  ]),
  ...people(2, 'ramkishan', [
    ['adepu-ramkishan', 'Adepu RamKishan', 'RamKishan', 'male', '3rd son'],
    ['adepu-sandhya', 'Adepu Sandhya', 'Sandhya', 'female', ''],
  ]),
  ...people(3, 'ramkishan', [
    ['adepu-sanjay-bhargav', 'Adepu Sanjay Bhargav', 'Sanjay', 'male', '', { birthDate: '--06-15' }],
    ['adepu-srinitha', 'Adepu Srinitha', 'Srinitha', 'female', ''],
  ]),
  ...people(2, 'chakrapani', [
    ['adepu-chakrapani', 'Adepu Chakrapani', 'Chakrapani', 'male', '4th son'],
    ['adepu-surekha', 'Adepu Surekha', 'Surekha', 'female', ''],
  ]),
  ...people(3, 'chakrapani', [
    ['adepu-akhilesh-bhargav', 'Adepu Akhilesh Bhargav', 'Akhilesh', 'male', ''],
    ['adepu-vyshnavi', 'Adepu Vyshnavi', 'Vyshnavi', 'female', 'Dancer', { birthDate: '--09-05' }],
  ]),
  ...people(2, 'srinivasulu', [
    ['adepu-srinivasulu', 'Adepu Srinivasulu', 'Srinivasulu', 'male', '5th son, youngest'],
    ['adepu-anitha', 'Adepu Anitha', 'Anitha', 'female', ''],
  ]),
  ...people(3, 'srinivasulu', [
    [
      'adepu-vaatsava-sri-bhargav',
      'Adepu Vaatsava Sri Bhargav',
      'Vaatsava',
      'male',
      '',
      { birthDate: '--11-12' },
    ],
    ['adepu-goutham-sri-bhargav', 'Adepu Goutham Sri Bhargav', 'Goutham', 'male', ''],
  ]),
]

const couples: [string, string, string[]][] = [
  [
    'adepu-bixapathi',
    'adepu-laxmi',
    [
      'adepu-venkata-mallikarjun',
      'pasunooti-jaya',
      'adepu-ramkishan',
      'adepu-chakrapani',
      'adepu-srinivasulu',
    ],
  ],
  ['adepu-venkata-mallikarjun', 'adepu-madhavi', ['adepu-neeharika', 'adepu-shiva-bhargava-nishanth']],
  ['pasunooti-jaya', 'pasunooti-sadhanandam', ['pasunooti-sandeep', 'bavitha', 'pranitha']],
  ['adepu-ramkishan', 'adepu-sandhya', ['adepu-sanjay-bhargav', 'adepu-srinitha']],
  ['adepu-chakrapani', 'adepu-surekha', ['adepu-akhilesh-bhargav', 'adepu-vyshnavi']],
  ['adepu-srinivasulu', 'adepu-anitha', ['adepu-vaatsava-sri-bhargav', 'adepu-goutham-sri-bhargav']],
]

const link = (from: string, type: 'parentOf' | 'spouseOf', to: string): [string, Input<'relationships'>] => [
  `${from}_${type}_${to}`,
  { from, to, type },
]

const numbered = <T>(prefix: string, list: T[]): Record<string, T & { order: number }> =>
  Object.fromEntries(list.map((item, order) => [`${prefix}-${order + 1}`, { ...item, order }]))

export const seed = {
  members: Object.fromEntries(all.map(({ id, data }, order) => [id, { ...data, kolamSeed: id, order }])),
  relationships: Object.fromEntries(
    couples.flatMap(([a, b, children]) => [
      link(a, 'spouseOf', b),
      ...children.flatMap((child) => [link(a, 'parentOf', child), link(b, 'parentOf', child)]),
    ]),
  ),
  branches: {
    mallikarjun: {
      slug: 'mallikarjun',
      name: 'Mallikarjun & Madhavi',
      color: '#7C5E3C',
      founderId: 'adepu-venkata-mallikarjun',
      spouseId: 'adepu-madhavi',
      order: 0,
    },
    jaya: {
      slug: 'jaya',
      name: 'Jaya & Sadhanandam',
      color: '#6B7C5C',
      founderId: 'pasunooti-jaya',
      spouseId: 'pasunooti-sadhanandam',
      order: 1,
    },
    ramkishan: {
      slug: 'ramkishan',
      name: 'RamKishan & Sandhya',
      color: '#5C6B7C',
      founderId: 'adepu-ramkishan',
      spouseId: 'adepu-sandhya',
      order: 2,
    },
    chakrapani: {
      slug: 'chakrapani',
      name: 'Chakrapani & Surekha',
      color: '#7C5C6B',
      founderId: 'adepu-chakrapani',
      spouseId: 'adepu-surekha',
      order: 3,
    },
    srinivasulu: {
      slug: 'srinivasulu',
      name: 'Srinivasulu & Anitha',
      color: '#5C7C6B',
      founderId: 'adepu-srinivasulu',
      spouseId: 'adepu-anitha',
      order: 4,
    },
  },
  events: {
    'grandparents-anniversary': {
      title: 'Bixapathi and Laxmi’s anniversary',
      type: 'anniversary',
      date: '--05-15',
      recursYearly: true,
      memberIds: ['adepu-bixapathi', 'adepu-laxmi'],
    },
  },
  albums: Object.fromEntries(
    (['weddings', 'festivals', 'childhood', 'gatherings', 'milestones'] as const).map((category, order) => [
      category,
      { title: category.charAt(0).toUpperCase() + category.slice(1), slug: category, category, order },
    ]),
  ),
  stories: {
    'how-it-all-began': {
      slug: 'how-it-all-began',
      title: 'How It All Began',
      era: '1975',
      status: 'published',
    },
    'the-first-generation-grows-up': {
      slug: 'the-first-generation-grows-up',
      title: 'The First Generation Grows Up',
      era: '1990s',
      status: 'published',
    },
    'the-family-expands': {
      slug: 'the-family-expands',
      title: 'The Family Expands',
      era: '2000s',
      status: 'published',
    },
    'the-next-generation': {
      slug: 'the-next-generation',
      title: 'The Next Generation',
      era: '2010s',
      status: 'published',
    },
    'festival-traditions': {
      slug: 'festival-traditions',
      title: 'Festival Traditions',
      era: 'today',
      status: 'published',
    },
  },
  achievements: {
    'neeharika-mbbs': { title: 'MBBS', memberId: 'adepu-neeharika', category: 'education' },
  },
  archiveItems: numbered('archive', [
    {
      title: 'Family Constitution',
      dateLabel: '1980',
      kind: 'document' as const,
      visibility: 'family' as const,
    },
    {
      title: 'Grandparents’ Wedding Photo',
      dateLabel: '1975',
      kind: 'photo' as const,
      visibility: 'family' as const,
    },
    {
      title: 'Handwritten Letters',
      dateLabel: '1985–2000',
      kind: 'letter' as const,
      visibility: 'family' as const,
    },
    { title: 'Grandmother Laxmi’s Recipe Book', kind: 'book' as const, visibility: 'family' as const },
    { title: 'First Family Photo', dateLabel: '1990', kind: 'photo' as const, visibility: 'family' as const },
    { title: 'School Certificates', kind: 'certificate' as const, visibility: 'family' as const },
    { title: 'Wedding Albums', kind: 'album' as const, visibility: 'family' as const },
  ]),
  timeCapsules: {
    'capsule-2030': { title: 'Letter to the Future', unlockYear: 2030 },
    'capsule-2035': { title: 'Grandchildren’s Predictions', unlockYear: 2035 },
    'capsule-2040': { title: 'Family Portrait & Message', unlockYear: 2040 },
  },
  quizQuestions: numbered('quiz', [
    {
      question: 'In which year does the family story begin?',
      options: ['1965', '1975', '1985', '1990'],
      answer: 1,
    },
    {
      question: 'How many children do Bixapathi and Laxmi have?',
      options: ['Three', 'Four', 'Five', 'Six'],
      answer: 2,
    },
    { question: 'How many grandchildren are there?', options: ['9', '10', '11', '12'], answer: 2 },
    {
      question: 'Who is the youngest of the five?',
      options: ['Chakrapani', 'RamKishan', 'Mallikarjun', 'Srinivasulu'],
      answer: 3,
    },
    {
      question: 'Which branch carries the Pasunooti name?',
      options: ['Jaya’s', 'RamKishan’s', 'Chakrapani’s', 'Srinivasulu’s'],
      answer: 0,
    },
    {
      question: 'Who in the family is a doctor?',
      options: ['Srinitha', 'Neeharika', 'Pranitha', 'Vyshnavi'],
      answer: 1,
    },
    { question: 'Who is the dancer?', options: ['Bavitha', 'Srinitha', 'Vyshnavi', 'Neeharika'], answer: 2 },
    {
      question: 'When is the grandparents’ anniversary?',
      options: ['14 January', '15 May', '15 June', '12 November'],
      answer: 1,
    },
  ]),
  // The family has not named the candidates for two of these, so they wait as drafts.
  polls: numbered('poll', [
    { question: 'Who is the best cook in the family?', options: [] as string[], state: 'draft' as const },
    {
      question: 'Which festival is your favourite?',
      options: ['Sankranti', 'Ugadi', 'Dasara', 'Diwali'],
      state: 'open' as const,
    },
    { question: 'What is your best family memory?', options: [] as string[], state: 'draft' as const },
  ]),
} satisfies Seed
