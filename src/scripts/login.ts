import {
  GoogleAuthProvider,
  isSignInWithEmailLink,
  sendSignInLinkToEmail,
  signInWithEmailLink,
  signInWithPopup,
  type User,
} from 'firebase/auth'
import { appCheckToken, auth } from '@/lib/firebase-client'

const box = document.querySelector<HTMLElement>('[data-login]') as HTMLElement
const google = box.querySelector<HTMLButtonElement>('[data-google]') as HTMLButtonElement
const form = box.querySelector<HTMLFormElement>('form') as HTMLFormElement
const input = form.elements.namedItem('email') as HTMLInputElement
const send = form.querySelector<HTMLButtonElement>('button') as HTMLButtonElement
const status = box.querySelector<HTMLElement>('[data-status]') as HTMLElement
const query = new URLSearchParams(location.search)
const EMAIL = 'adepu-email'

type Message = 'working' | 'sent' | 'failed' | 'confirmEmail' | 'reauth'
const say = (key: Message) => {
  status.textContent = box.dataset[key] ?? ''
}
const busy = (on: boolean) => {
  google.disabled = on
  send.disabled = on
}

/** Only ever goes to a page on this site. */
function nextPage(): string {
  const url = new URL(query.get('next') ?? (box.dataset.home as string), location.origin)
  return url.origin === location.origin ? url.pathname + url.search : (box.dataset.home as string)
}

async function openSession(user: User, retry = true): Promise<void> {
  const { token: csrf } = await fetch('/api/csrf').then((r) => r.json())
  const response = await fetch('/api/session', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Firebase-AppCheck': await appCheckToken() },
    body: JSON.stringify({ idToken: await user.getIdToken(!retry), csrf }),
  })
  const result: { ok?: boolean; refresh?: boolean; error?: string } = await response.json()
  if (result.ok) {
    localStorage.removeItem(EMAIL)
    location.replace(nextPage())
    return
  }
  // First visit, or a changed role: the new claims are only in a freshly fetched token.
  if (result.refresh && retry) return openSession(user, false)
  if (result.error === 'not-invited') {
    box.hidden = true
    const card = document.querySelector<HTMLElement>('[data-not-invited]') as HTMLElement
    card.hidden = false
    card.focus()
    return
  }
  throw new Error(result.error ?? 'failed')
}

async function attempt(work: () => Promise<unknown>) {
  busy(true)
  say('working')
  try {
    await work()
  } catch (error) {
    const closed = ['auth/popup-closed-by-user', 'auth/cancelled-popup-request']
    if (closed.includes((error as { code?: string }).code ?? '')) status.textContent = ''
    else say('failed')
  } finally {
    busy(false)
  }
}

google.addEventListener('click', () =>
  attempt(async () => openSession((await signInWithPopup(auth, new GoogleAuthProvider())).user)),
)

const returning = isSignInWithEmailLink(auth, location.href)
const finish = (email: string) =>
  attempt(async () => openSession((await signInWithEmailLink(auth, email, location.href)).user))

form.addEventListener('submit', (event) => {
  event.preventDefault()
  const email = input.value.trim().toLowerCase()
  if (returning) {
    finish(email)
    return
  }
  attempt(async () => {
    const url = new URL(location.pathname, location.origin)
    url.searchParams.set('next', nextPage())
    await sendSignInLinkToEmail(auth, email, { url: url.href, handleCodeInApp: true })
    localStorage.setItem(EMAIL, email)
    say('sent')
  })
})

if (returning) {
  const email = localStorage.getItem(EMAIL)
  if (email) finish(email)
  else {
    say('confirmEmail')
    input.focus()
  }
} else if (query.has('reauth')) say('reauth')
