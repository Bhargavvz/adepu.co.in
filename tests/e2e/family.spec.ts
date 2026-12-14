import AxeBuilder from '@axe-core/playwright'
import { expect, signIn, test } from './support'

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']
const PAGES = [
  '/home',
  '/members',
  '/members/adepu-laxmi',
  '/branches/jaya',
  '/family-tree',
  '/gallery',
  '/gallery/weddings',
  '/events',
  '/stories',
  '/stories/how-it-all-began',
  '/achievements',
  '/recipes',
  '/archive',
  '/time-capsule',
  '/fun',
  '/me',
]
const SCREENS = [
  '',
  'approvals',
  'homepage',
  'members',
  'relationships',
  'branches',
  'invites',
  'media',
  'albums',
  'events',
  'festivals',
  'stories',
  'recipes',
  'achievements',
  'archive',
  'capsules',
  'quiz',
  'polls',
  'emails',
  'audit',
  'trash',
  'backups',
  'settings',
]

test('family pages send visitors to sign in', async ({ page, request }) => {
  for (const path of [...PAGES.filter((p) => !p.startsWith('/stories')), '/admin', '/styleguide']) {
    await page.goto(path)
    expect(new URL(page.url()).pathname, path).toBe('/login')
  }
  expect((await request.get('/api/search.json')).status()).toBe(401)
  expect((await request.get('/api/admin/export')).status()).toBe(401)
})

test.describe('someone without an invite', () => {
  test('gets no session', async ({ page, errors }) => {
    expect(await signIn(page, 'stranger')).toBe(403)
    await page.goto('/home')
    expect(new URL(page.url()).pathname).toBe('/login')
    // The refused request shows in the console, as it should.
    errors.length = 0
  })
})

test('a member reads everything, in both languages', async ({ page }) => {
  test.setTimeout(180_000)
  expect(await signIn(page, 'member')).toBe(200)
  for (const path of PAGES) {
    const response = await page.goto(path)
    expect.soft(response?.status(), path).toBe(200)
    expect.soft(new URL(page.url()).pathname).toBe(path)
    expect
      .soft(response?.headers()['x-robots-tag'] ?? '', path)
      .toMatch(path.startsWith('/stories') ? /^/ : /noindex/)
    await page.waitForLoadState('networkidle')
    const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze()
    expect
      .soft(violations.map((v) => `${path} ${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`))
      .toEqual([])
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect.soft(overflow, path).toBeLessThanOrEqual(0)
    expect.soft((await page.goto(`/te${path}`))?.status(), `/te${path}`).toBe(200)
  }
})

test('a member stays out of the admin', async ({ page }) => {
  await signIn(page, 'member')
  await page.goto('/admin')
  expect(new URL(page.url()).pathname).toBe('/home')
  expect((await page.request.get('/api/admin/export')).status()).toBe(403)
})

test('the tree names a relationship in Telugu', async ({ page }) => {
  await signIn(page, 'member')
  await page.goto('/family-tree')
  await page.getByLabel('First person').selectOption('adepu-shiva-bhargava-nishanth')
  await page.getByLabel('Second person').selectOption('adepu-srinivasulu')
  await expect(page.getByText('Babai').first()).toBeVisible()
})

test('a wish waits until an editor approves it', async ({ page, browser }) => {
  await signIn(page, 'member')
  const wish = `A test wish ${Date.now()}`
  await page.goto('/fun')
  const form = page.locator('[data-form=wish]')
  await form.getByRole('textbox').fill(wish)
  await form.getByRole('button').click()
  await expect(page.locator('#notice')).toBeVisible()

  const context = await browser.newContext({ baseURL: 'http://127.0.0.1:4321' })
  const desk = await context.newPage()
  await signIn(desk, 'editor')
  await desk.goto('/admin/approvals')
  const item = desk.getByRole('listitem').filter({ hasText: wish })
  await item.getByRole('checkbox').check()
  await desk.getByRole('button', { name: 'Approve 1' }).click()
  await expect(item).toHaveCount(0)
  await context.close()

  await page.goto('/fun')
  await expect(page.getByText(wish)).toBeVisible()
})

test('every admin screen opens and is accessible', async ({ page }) => {
  test.setTimeout(180_000)
  await signIn(page, 'owner')
  for (const screen of SCREENS) {
    await page.goto(`/admin/${screen}`)
    await expect(page.getByRole('heading', { level: 1 }), screen).toBeVisible()
    await page.waitForLoadState('networkidle')
    await expect(page.getByText('This did not load'), screen).toHaveCount(0)
    const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze()
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(overflow, screen).toBeLessThanOrEqual(0)
    expect(violations.map((v) => `${screen} ${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`)).toEqual(
      [],
    )
  }
})

test('an admin adds an event, changes it, deletes it and takes that back', async ({ page }) => {
  await signIn(page, 'admin')
  const name = `Test picnic ${Date.now()}`
  await page.goto('/admin/events')
  await page.getByRole('button', { name: 'Add event' }).click()
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('dialog').getByText('Required').first()).toBeVisible()
  await page.getByLabel('Title').fill(name)
  await page.getByLabel('Date', { exact: true }).fill('2027-01-20')
  await page.getByRole('button', { name: 'Save' }).click()
  const row = page.getByRole('row').filter({ hasText: name })
  await expect(row).toContainText('20 January 2027')

  await row.getByRole('button', { name }).click()
  await page.getByLabel('Date', { exact: true }).fill('2027-01-21')
  await page.keyboard.press('Control+s')
  await expect(row).toContainText('21 January 2027')

  await row.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'Delete 1' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click()
  await expect(row).toHaveCount(0)
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(row).toHaveCount(1)
})

test('signing out closes the family pages', async ({ page }) => {
  await signIn(page, 'member')
  await page.goto('/home')
  await page.evaluate(() => (document.querySelector('[data-sign-out]') as HTMLButtonElement).click())
  await page.waitForURL((url) => url.pathname === '/')
  await page.goto('/home')
  expect(new URL(page.url()).pathname).toBe('/login')
})
