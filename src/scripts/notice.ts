let timer = 0

/** Shows one short message at the bottom of the page and reads it out to screen readers. */
export function notice(text: string) {
  const box = document.getElementById('notice')
  if (!box) return
  box.textContent = text
  box.hidden = false
  clearTimeout(timer)
  timer = window.setTimeout(() => {
    box.hidden = true
  }, 6000)
}
