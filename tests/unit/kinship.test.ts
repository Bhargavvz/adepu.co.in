import { describe, expect, it } from 'vitest'
import { Family } from '@/shared/kinship'
import { schemas } from '@/shared/schemas'
import { seed } from '@/shared/seed-data'

const parse = <C extends 'members' | 'relationships'>(name: C) =>
  Object.entries(seed[name]).map(([id, data]) => ({ ...schemas[name].parse(data), id })) as never[]
const family = new Family(parse('members'), parse('relationships'))
const telugu = (from: string, to: string) => family.relate(from, to)?.telugu

const NISHANTH = 'adepu-shiva-bhargava-nishanth'
const NEEHARIKA = 'adepu-neeharika'
const MALLIKARJUN = 'adepu-venkata-mallikarjun'
const MADHAVI = 'adepu-madhavi'
const JAYA = 'pasunooti-jaya'
const SADHANANDAM = 'pasunooti-sadhanandam'
const SANDEEP = 'pasunooti-sandeep'
const BIXAPATHI = 'adepu-bixapathi'
const LAXMI = 'adepu-laxmi'
const RAMKISHAN = 'adepu-ramkishan'
const SANDHYA = 'adepu-sandhya'
const SANJAY = 'adepu-sanjay-bhargav'
const SRINIVASULU = 'adepu-srinivasulu'
const ANITHA = 'adepu-anitha'

describe('Telugu kinship words', () => {
  it.each([
    [NISHANTH, MALLIKARJUN, 'Nanna'],
    [NISHANTH, MADHAVI, 'Amma'],
    [MALLIKARJUN, NISHANTH, 'Koduku'],
    [MALLIKARJUN, NEEHARIKA, 'Kuthuru'],
    [MALLIKARJUN, MADHAVI, 'Bharya'],
    [MADHAVI, MALLIKARJUN, 'Bharta'],
    [NISHANTH, BIXAPATHI, 'Thatha'],
    [NISHANTH, LAXMI, 'Nanamma'],
    [SANDEEP, LAXMI, 'Ammamma'],
    [BIXAPATHI, NISHANTH, 'Manavadu'],
    [LAXMI, NEEHARIKA, 'Manavaralu'],
    [NISHANTH, NEEHARIKA, 'Akka'],
    [NEEHARIKA, NISHANTH, 'Tammudu'],
    [JAYA, MALLIKARJUN, 'Anna'],
    [MALLIKARJUN, JAYA, 'Chelli'],
    [NISHANTH, SRINIVASULU, 'Babai'],
    [NISHANTH, ANITHA, 'Pinni'],
    [SANJAY, MALLIKARJUN, 'Peddananna'],
    [SANJAY, MADHAVI, 'Peddamma'],
    [NISHANTH, JAYA, 'Atta'],
    [NISHANTH, SADHANANDAM, 'Mavayya'],
    [SANDEEP, RAMKISHAN, 'Mavayya'],
    [SANDEEP, SANDHYA, 'Atta'],
    [RAMKISHAN, SANDEEP, 'Menalludu'],
    [RAMKISHAN, NISHANTH, 'Koduku'],
    [SADHANANDAM, RAMKISHAN, 'Bavamaridi'],
    [RAMKISHAN, SADHANANDAM, 'Bava'],
    [RAMKISHAN, MADHAVI, 'Vadina'],
    [MADHAVI, BIXAPATHI, 'Mavayya'],
    [MADHAVI, LAXMI, 'Atta'],
    [BIXAPATHI, SADHANANDAM, 'Alludu'],
    [LAXMI, MADHAVI, 'Kodalu'],
  ])('%s calls %s %s', (from, to, word) => expect(telugu(from, to)).toBe(word))

  it('gives no word when cousins’ ages are unknown', () => {
    expect(family.relate(NISHANTH, SANJAY)).toMatchObject({
      telugu: null,
      english: 'Cousin, father’s brother’s son',
    })
  })

  it('always has an English description, between any two people', () => {
    const ids = [...family.people.keys()]
    for (const a of ids) for (const b of ids) if (a !== b) expect(family.relate(a, b)?.english).toBeTruthy()
  })
})

describe('new links', () => {
  const problem = (from: string, type: 'parentOf' | 'spouseOf', to: string) =>
    family.problemWith({ from, to, type })
  it.each([
    ['a loop', NISHANTH, 'parentOf', BIXAPATHI, /own ancestor|two parents/],
    ['a third parent', RAMKISHAN, 'parentOf', NISHANTH, /two parents/],
    ['a repeat', MALLIKARJUN, 'parentOf', NISHANTH, /already linked/],
    ['a repeated marriage, the other way round', MADHAVI, 'spouseOf', MALLIKARJUN, /already recorded/],
    ['marrying a descendant', BIXAPATHI, 'spouseOf', NISHANTH, /descends/],
    ['oneself', NISHANTH, 'spouseOf', NISHANTH, /themselves/],
  ] as const)('refuses %s', (_what, from, type, to, message) =>
    expect(problem(from, type, to)).toMatch(message),
  )

  it('refuses a loop even when there is room for a parent', () => {
    expect(problem(NISHANTH, 'parentOf', BIXAPATHI)).toMatch(/own ancestor/)
  })
  it('accepts a marriage between unrelated people', () => {
    expect(problem(SANDEEP, 'spouseOf', NEEHARIKA)).toBeNull()
  })
})
