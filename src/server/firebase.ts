import {
  PUBLIC_FIREBASE_PROJECT_ID,
  PUBLIC_FIREBASE_STORAGE_BUCKET,
  PUBLIC_USE_EMULATORS,
} from 'astro:env/client'
import { FIREBASE_SERVICE_ACCOUNT } from 'astro:env/server'
import { cert, getApps, initializeApp } from 'firebase-admin/app'
import { getAppCheck } from 'firebase-admin/app-check'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'
import { getStorage } from 'firebase-admin/storage'

if (PUBLIC_USE_EMULATORS) {
  process.env.FIREBASE_AUTH_EMULATOR_HOST ??= '127.0.0.1:9099'
  process.env.FIRESTORE_EMULATOR_HOST ??= '127.0.0.1:8080'
  process.env.FIREBASE_STORAGE_EMULATOR_HOST ??= '127.0.0.1:9199'
}

const app =
  getApps()[0] ??
  initializeApp({
    projectId: PUBLIC_FIREBASE_PROJECT_ID,
    storageBucket: PUBLIC_FIREBASE_STORAGE_BUCKET,
    ...(FIREBASE_SERVICE_ACCOUNT && {
      credential: cert(JSON.parse(Buffer.from(FIREBASE_SERVICE_ACCOUNT, 'base64').toString('utf8'))),
    }),
  })

export const emulated = PUBLIC_USE_EMULATORS
export const auth = getAuth(app)
export const db = getFirestore(app)
export const bucket = getStorage(app).bucket()
export const appCheck = getAppCheck(app)
