// The photo viewer is React, so it only loads once someone opens a photo. Without it the link opens the picture.
for (const grid of document.querySelectorAll('[data-lightbox]')) {
  grid.addEventListener('click', async (event) => {
    const { ctrlKey, metaKey, shiftKey } = event as MouseEvent
    const link = (event.target as Element).closest<HTMLAnchorElement>('[data-photo]')
    if (!link || ctrlKey || metaKey || shiftKey) return
    event.preventDefault()
    const links = [...grid.querySelectorAll<HTMLAnchorElement>('[data-photo]')]
    const items = links.map((a) => JSON.parse(a.dataset.photo as string))
    const { openLightbox } = await import('@/islands/lightbox')
    openLightbox(items, links.indexOf(link), link)
  })
}

export {}
