import { defineSecret, defineString } from 'firebase-functions/params'

export const OWNER_EMAILS = defineString('OWNER_EMAILS', {
  description: 'The same comma-separated owner addresses as on Vercel.',
})
export const BACKUP_BUCKET = defineString('BACKUP_BUCKET', {
  description: 'A private bucket in asia-south1 for nightly exports, without gs://.',
})
export const RESEND_API_KEY = defineSecret('RESEND_API_KEY')

export const SITE = 'https://adepu.co.in'
export const SENDER = 'The Adepu Family <family@adepu.co.in>'
export const isEmulator = process.env.FUNCTIONS_EMULATOR === 'true'

export const ownerEmails = (): string[] =>
  OWNER_EMAILS.value()
    .split(',')
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean)
