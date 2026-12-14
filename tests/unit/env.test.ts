import { describe, expect, it } from 'vitest'
import { checkEnv } from '@/env/check'
import { parseOwnerEmails } from '@/env/owners'

const local = {
  OWNER_EMAILS: 'owner@example.com',
  PUBLIC_USE_EMULATORS: 'true',
  PUBLIC_FIREBASE_PROJECT_ID: 'demo-adepu',
}

const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64')
const account = { project_id: 'adepu-live', client_email: 'sa@example.com', private_key: 'PRIVATE KEY' }
const live = {
  OWNER_EMAILS: 'owner@example.com',
  PUBLIC_FIREBASE_PROJECT_ID: 'adepu-live',
  PUBLIC_RECAPTCHA_SITE_KEY: 'site-key',
  FIREBASE_SERVICE_ACCOUNT: encode(account),
  VERCEL: '1',
}

describe('parseOwnerEmails', () => {
  it('trims, lower-cases and removes duplicates', () => {
    expect(parseOwnerEmails(' A@Example.com, b@example.com,a@example.com, ')).toEqual([
      'a@example.com',
      'b@example.com',
    ])
  })

  it.each([undefined, '', ' , ', 'not-an-email', 'a@example.com, broken'])('rejects %j', (raw) => {
    expect(() => parseOwnerEmails(raw)).toThrow('OWNER_EMAILS')
  })
})

describe('checkEnv', () => {
  it('accepts a local and a live setup', () => {
    expect(() => checkEnv(local)).not.toThrow()
    expect(() => checkEnv(live)).not.toThrow()
  })

  it.each([
    'PUBLIC_USE_EMULATORS',
    'FIREBASE_AUTH_EMULATOR_HOST',
    'FIRESTORE_EMULATOR_HOST',
    'FIREBASE_STORAGE_EMULATOR_HOST',
  ])('refuses %s on Vercel', (name) => {
    expect(() => checkEnv({ ...live, [name]: 'true' })).toThrow('never be used on Vercel')
  })

  it('refuses a real project with the emulators', () => {
    expect(() => checkEnv({ ...local, PUBLIC_FIREBASE_PROJECT_ID: 'adepu-live' })).toThrow('demo-')
  })

  it('refuses a missing, broken or mismatched service account', () => {
    for (const value of [undefined, 'nonsense', encode({ project_id: 'adepu-live' })]) {
      expect(() => checkEnv({ ...live, FIREBASE_SERVICE_ACCOUNT: value })).toThrow('base64-encoded')
    }
    const other = encode({ ...account, project_id: 'other' })
    expect(() => checkEnv({ ...live, FIREBASE_SERVICE_ACCOUNT: other })).toThrow('different project')
  })

  it('requires the App Check key on a live setup', () => {
    expect(() => checkEnv({ ...live, PUBLIC_RECAPTCHA_SITE_KEY: '' })).toThrow('RECAPTCHA')
  })
})
