import { useEffect, useRef, useSyncExternalStore } from 'react'

interface Toast {
  id: number
  text: string
  bad?: boolean
  undo?: (() => void) | undefined
}
interface Question {
  title: string
  text: string
  action: string
  answer: (yes: boolean) => void
}

let toasts: Toast[] = []
let question: Question | null = null
let nextId = 1
const listeners = new Set<() => void>()
const changed = () => {
  for (const listener of listeners) listener()
}
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
const dismiss = (id: number) => {
  toasts = toasts.filter((toast) => toast.id !== id)
  changed()
}

export function toast(text: string, options: { bad?: boolean; undo?: () => void } = {}) {
  const id = nextId++
  toasts = [...toasts.slice(-2), { id, text, ...options }]
  changed()
  setTimeout(() => dismiss(id), options.undo || options.bad ? 10_000 : 4000)
}

/** Resolves to true only when the person presses the named button. */
export const confirm = (title: string, text: string, action: string) =>
  new Promise<boolean>((resolve) => {
    question = {
      title,
      text,
      action,
      answer: (yes) => {
        question = null
        changed()
        resolve(yes)
      },
    }
    changed()
  })

function Confirm({ question }: { question: Question }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => dialog.current?.showModal(), [])
  return (
    <dialog
      ref={dialog}
      aria-labelledby="confirm-title"
      onCancel={(event) => {
        event.preventDefault()
        question.answer(false)
      }}
      className="m-auto max-w-md border border-muted bg-sheet p-6 text-ink backdrop:bg-ink/50"
    >
      <h2 id="confirm-title" className="text-2xl">
        {question.title}
      </h2>
      <p className="mt-3">{question.text}</p>
      <div className="mt-6 flex justify-end gap-3">
        <button type="button" className="button quiet" onClick={() => question.answer(false)}>
          Cancel
        </button>
        <button type="button" className="button danger" onClick={() => question.answer(true)}>
          {question.action}
        </button>
      </div>
    </dialog>
  )
}

export function Feedback() {
  const current = useSyncExternalStore(subscribe, () => toasts)
  const asking = useSyncExternalStore(subscribe, () => question)
  return (
    <>
      <div
        className="fixed inset-x-4 bottom-4 z-50 grid justify-items-end gap-2"
        role="status"
        aria-live="polite"
      >
        {current.map((item) => (
          <div
            key={item.id}
            className={`flex items-center gap-4 rounded-sm px-4 py-3 text-paper ${item.bad ? 'bg-kumkum' : 'bg-ink'}`}
          >
            <span>{item.text}</span>
            {item.undo && (
              <button
                type="button"
                className="min-h-8 font-semibold underline"
                onClick={() => {
                  item.undo?.()
                  dismiss(item.id)
                }}
              >
                Undo
              </button>
            )}
          </div>
        ))}
      </div>
      {asking && <Confirm question={asking} />}
    </>
  )
}
