import { actions, isInputError } from 'astro:actions'
import { notice } from './notice'

type Result = { error?: Error | undefined }
const text = (data: FormData, name: string) => String(data.get(name) ?? '').trim()
const orNull = (value: string) => value || null

/** One entry per data-form value. Each turns the form into an action call. */
const senders: Record<string, (data: FormData) => Promise<Result>> = {
  vote: (d) => actions.family.vote({ pollId: text(d, 'pollId'), option: Number(d.get('option')) }),
  wish: (d) =>
    actions.family.sendWish({ message: text(d, 'message'), forMemberId: orNull(text(d, 'forMemberId')) }),
  story: (d) =>
    actions.family.submitStory({
      title: text(d, 'title'),
      era: text(d, 'era') as never,
      text: text(d, 'text'),
    }),
  removal: (d) => actions.family.requestRemoval({ what: text(d, 'what') }),
  rsvp: (d) =>
    actions.family.rsvp({
      eventId: text(d, 'eventId'),
      answer: text(d, 'answer') as never,
      guests: Number(d.get('guests') ?? 0),
    }),
  profile: (d) =>
    actions.family.saveProfile({
      teluguName: text(d, 'teluguName'),
      bio: text(d, 'bio'),
      birthDate: orNull(text(d, 'birthDate')),
      education: text(d, 'education'),
      profession: text(d, 'profession'),
      city: text(d, 'city'),
      visibility: text(d, 'visibility') as never,
    }),
}

function explain(form: HTMLFormElement, error: Error): string {
  if (isInputError(error)) {
    const [name, messages] = Object.entries(error.fields)[0] ?? []
    const field = name ? form.elements.namedItem(name) : null
    if (field instanceof HTMLElement) {
      field.setAttribute('aria-invalid', 'true')
      field.focus()
    }
    const first = (messages as string[] | undefined)?.[0]
    if (first) return first
  }
  return navigator.onLine && error.message ? error.message : (form.dataset.failed ?? '')
}

for (const form of document.querySelectorAll<HTMLFormElement>('form[data-form]')) {
  const send = senders[form.dataset.form ?? '']
  if (!send) continue
  form.addEventListener('submit', async (event) => {
    event.preventDefault()
    const buttons = form.querySelectorAll('button')
    const data = new FormData(form, event.submitter)
    for (const button of buttons) button.disabled = true
    for (const field of form.querySelectorAll('[aria-invalid]')) field.removeAttribute('aria-invalid')
    const { error } = await send(data).catch((reason: Error) => ({ error: reason }))
    for (const button of buttons) button.disabled = false

    if (error) {
      notice(explain(form, error))
      return
    }
    notice(form.dataset.done ?? '')
    if (form.dataset.after === 'reload') location.reload()
    else if (form.dataset.after !== 'keep') form.reset()
  })
}
