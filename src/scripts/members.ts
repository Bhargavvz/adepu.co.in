const list = document.querySelector<HTMLElement>('[data-members]') as HTMLElement
const form = document.querySelector<HTMLFormElement>('[data-filters]') as HTMLFormElement
const none = document.querySelector<HTMLElement>('[data-none]') as HTMLElement
const count = document.querySelector<HTMLElement>('[data-count]') as HTMLElement
const items = [...list.querySelectorAll<HTMLElement>('li')]

function apply() {
  const data = new FormData(form)
  const generation = data.get('generation')
  const branch = data.get('branch')
  let shown = 0
  for (const item of items) {
    const fits =
      (!generation || item.dataset.generation === generation) && (!branch || item.dataset.branch === branch)
    item.hidden = !fits
    if (fits) shown++
  }
  none.hidden = shown > 0
  count.textContent = `${shown} / ${items.length}`
}

form.addEventListener('change', async () => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return apply()
  const [{ gsap }, { Flip }] = await Promise.all([import('gsap'), import('gsap/Flip')])
  gsap.registerPlugin(Flip)
  const before = Flip.getState(items)
  apply()
  Flip.from(before, { duration: 0.4, ease: 'power3.out' })
})
// The browser may restore a chosen filter when someone comes back to this page.
apply()

// The photo keeps to the side of the pointer that has room, so it never covers the name being read.
if (matchMedia('(min-width: 64rem) and (hover: hover)').matches) {
  let frame = 0
  list.addEventListener('pointermove', ({ clientX, clientY }) => {
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(() => {
      const x = clientX + 300 > innerWidth ? clientX - 290 : clientX + 32
      list.style.setProperty('--x', `${x}px`)
      list.style.setProperty('--y', `${Math.min(Math.max(clientY - 160, 16), innerHeight - 360)}px`)
    })
  })
}

export {}
