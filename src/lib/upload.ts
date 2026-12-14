import { actions } from 'astro:actions'
import { PUBLIC_USE_EMULATORS } from 'astro:env/client'
import { signInWithCustomToken } from 'firebase/auth'
import { connectStorageEmulator, getStorage, ref, uploadBytesResumable } from 'firebase/storage'
import { IMAGE_TYPES, MAX_IMAGE_BYTES, MAX_VIDEO_BYTES, VIDEO_TYPES } from '@/shared/schemas'
import { app, auth } from './firebase-client'

const storage = getStorage(app)
if (PUBLIC_USE_EMULATORS) connectStorageEmulator(storage, '127.0.0.1', 9199)

/** Signs this tab in to Storage for as long as the page is open, using the session the server already checked. */
async function signIn() {
  if (auth.currentUser) return
  const response = await fetch('/api/firebase-token')
  if (!response.ok) throw new Error('Please sign in again.')
  const { token } = (await response.json()) as { token: string }
  await signInWithCustomToken(auth, token)
}

const HEIC = { heic: 'image/heic', heif: 'image/heif' } as Record<string, string>

/** Some phones and most desktops leave the type of HEIC photos empty. */
const typeOf = (file: File) => file.type || HEIC[file.name.split('.').pop()?.toLowerCase() ?? ''] || ''

export async function uploadFile(
  file: File,
  albumId: string | null,
  onProgress: (part: number) => void,
): Promise<string> {
  const contentType = typeOf(file)
  const isImage = (IMAGE_TYPES as readonly string[]).includes(contentType)
  const isVideo = (VIDEO_TYPES as readonly string[]).includes(contentType)
  if (!isImage && !isVideo) throw new Error('This kind of file cannot be added.')
  if (file.size > (isImage ? MAX_IMAGE_BYTES : MAX_VIDEO_BYTES)) {
    throw new Error(isImage ? 'This photo is larger than 25 MB.' : 'This video is larger than 200 MB.')
  }

  await signIn()
  const { data, error } = await actions.family.createMedia({ type: isImage ? 'image' : 'video', albumId })
  if (error) throw error

  const task = uploadBytesResumable(ref(storage, data.path), file, { contentType })
  task.on('state_changed', (state) => onProgress(state.bytesTransferred / state.totalBytes))
  await task
  return data.id
}
