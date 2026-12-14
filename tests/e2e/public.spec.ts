import AxeBuilder from '@axe-core/playwright'
import { seed } from '../../src/shared/seed-data'
import { expect, test } from './support'

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']
const PAGES = ['/', '/about', '/tree', '/login', '/privacy', '/offline', '/stories']

for (const path of [...PAGES, ...PAGES.map((page) => `/te${page === '/' ? '' : page}`)]) {
  test(`${path} is accessible and fits the screen`, async ({ page }) => {
    await page.goto(path)
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
    await expect(page.locator('html')).toHaveAttribute('lang', path.startsWith('/te') ? 'te' : 'en')
    const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze()
    expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`)).toEqual([])
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(overflow).toBeLessThanOrEqual(0)
  })
}

test('public pages name nobody from the third generation', async ({ request }) => {
  const grandchildren = Object.values(seed.members).filter((m) => m.generation === 3)
  for (const path of ['/', '/about', '/tree', '/stories', '/te', '/te/tree']) {
    const html = await (await request.get(path)).text()
    for (const person of grandchildren) {
      expect(html, `${person.displayName} on ${path}`).not.toContain(person.displayName)
    }
  }
})

test('scripts and styles are locked down', async ({ page }) => {
  await page.goto('/')
  const policy =
    (await page.locator('meta[http-equiv="content-security-policy"]').getAttribute('content')) ?? ''
  expect(policy).toContain("default-src 'self'")
  const scripts = policy.split(';').find((part) => part.trim().startsWith('script-src ')) ?? ''
  expect(scripts).toContain('sha256-')
  expect(scripts).not.toContain('unsafe-')
})

test('share cards, icons and the manifest exist', async ({ request }) => {
  for (const name of ['home', 'about', 'tree', 'stories']) {
    const response = await request.get(`/og/${name}.png`)
    expect(response.headers()['content-type']).toMatch(/^image\//)
  }
  const manifest = await (await request.get('/manifest.webmanifest')).json()
  for (const { src } of manifest.icons) expect((await request.get(src)).status()).toBe(200)
  expect((await request.get('/sw.js')).status()).toBe(200)
  expect(await (await request.get('/robots.txt')).text()).toContain('Sitemap')
})

test('the sitemap lists public pages only', async ({ request }) => {
  const xml = await (await request.get('/sitemap-0.xml')).text()
  expect(xml).toContain('https://adepu.co.in/about')
  expect(xml).not.toMatch(/home<|members|gallery|admin|login/)
})

test('health check answers', async ({ request }) => {
  expect(await (await request.get('/api/health')).json()).toEqual({ ok: true })
})
