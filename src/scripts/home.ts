// GSAP is kept for a few signature moments, and never loads when someone has asked for less motion.
async function start() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return

  const [{ gsap }, { SplitText }, { ScrollTrigger }] = await Promise.all([
    import('gsap'),
    import('gsap/SplitText'),
    import('gsap/ScrollTrigger'),
  ])
  gsap.registerPlugin(SplitText, ScrollTrigger)

  await document.fonts.ready
  const name = document.querySelector('[data-settle]')
  if (name) {
    // Split only while it moves, so screen readers find one whole word.
    const split = new SplitText(name, { type: 'chars', aria: 'hidden' })
    gsap.from(split.chars, {
      yPercent: 24,
      rotate: () => gsap.utils.random(-5, 5),
      duration: 0.6,
      stagger: 0.05,
      ease: 'power3.out',
      onComplete: () => split.revert(),
    })
  }
  for (const card of document.querySelectorAll('[data-chapter-card]')) {
    gsap.from(card.querySelector('[data-kolam]'), {
      rotate: -40,
      ease: 'none',
      scrollTrigger: { trigger: card, start: 'top bottom', end: 'center center', scrub: 0.6 },
    })
  }

  // Smooth scrolling only where there is a mouse. Phones already do it better.
  if (matchMedia('(hover: hover) and (min-width: 64rem)').matches) {
    const { default: Lenis } = await import('lenis')
    const lenis = new Lenis({ lerp: 0.14 })
    lenis.on('scroll', ScrollTrigger.update)
    gsap.ticker.add((time) => lenis.raf(time * 1000))
    gsap.ticker.lagSmoothing(0)
  }

  // Confetti once a day, in turmeric and kumkum, when it is somebody's birthday.
  const today = new Date().toDateString()
  const observer = new MutationObserver(() => celebrate())
  const celebrate = () => {
    const card = document.querySelector('[data-birthday]')
    if (!card) return
    observer.disconnect()
    if (localStorage.getItem('confetti') === today) return
    localStorage.setItem('confetti', today)
    const { left, top, width } = card.getBoundingClientRect()
    for (let i = 0; i < 36; i++) {
      const bit = document.createElement('i')
      Object.assign(bit.style, {
        position: 'fixed',
        left: `${left + Math.random() * width}px`,
        top: `${top}px`,
        width: '8px',
        height: '4px',
        background: i % 2 ? 'var(--color-turmeric)' : 'var(--color-kumkum)',
        pointerEvents: 'none',
        zIndex: '50',
      })
      document.body.append(bit)
      gsap.to(bit, {
        x: gsap.utils.random(-120, 120),
        y: gsap.utils.random(120, 320),
        rotate: gsap.utils.random(-360, 360),
        opacity: 0,
        duration: gsap.utils.random(1, 2),
        ease: 'power1.in',
        onComplete: () => bit.remove(),
      })
    }
  }
  // The birthday list is a server island and arrives after the page.
  observer.observe(document.body, { childList: true, subtree: true })
  celebrate()
}

start()

export {}
