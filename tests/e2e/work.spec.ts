import AxeBuilder from '@axe-core/playwright'
import sharp from 'sharp'
import { expect, signIn, test } from './support'

/** Looks for the EXIF pointer to the GPS block, tag 0x8825, in either byte order. */
async function hasLocation(file: Buffer): Promise<boolean> {
  const exif = (await sharp(file).metadata()).exif
  return Boolean(exif?.includes(Buffer.from([0x88, 0x25])) || exif?.includes(Buffer.from([0x25, 0x88])))
}

test('a photo goes up, is made smaller, loses its location and reaches the album', async ({ page }) => {
  test.setTimeout(90_000)
  await signIn(page, 'editor')
  const caption = `Test photo ${Date.now()}`
  const file = await sharp({ create: { width: 1800, height: 1200, channels: 3, background: '#7c5e3c' } })
    .withExif({
      IFD0: { Copyright: 'test' },
      IFD2: { DateTimeOriginal: '2019:04:06 10:00:00' },
      IFD3: {
        GPSLatitudeRef: 'N',
        GPSLatitude: '17/1 23/1 0/1',
        GPSLongitudeRef: 'E',
        GPSLongitude: '78/1 28/1 0/1',
      },
    })
    .jpeg()
    .toBuffer()
  expect(await hasLocation(file)).toBe(true)

  await page.goto('/admin/media')
  await page.getByLabel('Album', { exact: true }).selectOption({ label: 'Gatherings' })
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'photo.jpg', mimeType: 'image/jpeg', buffer: file })
  const photo = page.getByRole('button', { name: 'Photo without a caption' }).first()
  await expect(photo.getByRole('img')).toBeVisible({ timeout: 60_000 })
  await photo.click()
  await expect(page.getByLabel('Taken on')).toHaveValue('2019-04-06')
  await page.getByRole('textbox', { name: 'Caption' }).fill(caption)
  await page.getByRole('checkbox', { name: 'Laxmi' }).check()
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)

  await page.goto('/gallery/gatherings')
  const shown = page.getByRole('img', { name: caption })
  await expect(shown).toBeVisible()
  const source = await shown.evaluate((img: HTMLImageElement) => img.currentSrc)
  expect(source).toMatch(/\.(avif|webp)$/)
  const small = await (await page.request.get(source)).body()
  expect((await sharp(small).metadata()).exif).toBeUndefined()
  const original = await (await page.request.get(source.replace(/[^/]+$/, 'original'))).body()
  expect(await hasLocation(original)).toBe(false)

  // The lightbox opens, shows the same photo and closes with Escape.
  await shown.click()
  await expect(page.getByRole('dialog')).toContainText(caption)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('a story saves itself while it is a draft, then goes live', async ({ page }) => {
  test.setTimeout(60_000)
  await signIn(page, 'editor')
  const title = `Test story ${Date.now()}`
  await page.goto('/admin/stories')
  await page.getByRole('button', { name: 'Add story' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Title', { exact: true }).fill(title)
  await expect(dialog.getByLabel('Web address')).toHaveValue(title.toLowerCase().replaceAll(' ', '-'))
  const body = dialog.getByRole('textbox', { name: 'Story' })
  await body.click()
  await page.keyboard.type('First line.')
  await dialog.getByRole('button', { name: 'Bold' }).click()
  await page.keyboard.type(' Bold words.')
  await expect(dialog.getByRole('status')).toContainText('Saved', { timeout: 10_000 })
  await dialog.getByLabel('Status').selectOption('published')
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(dialog).toHaveCount(0)

  await page.goto(`/stories/${title.toLowerCase().replaceAll(' ', '-')}`)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(title)
  await expect(page.locator('strong')).toContainText('Bold words.')
})

test('a sealed capsule shows nobody its message', async ({ page }) => {
  await signIn(page, 'owner')
  const title = `Test capsule ${Date.now()}`
  const secret = `Only for later ${Date.now()}`
  await page.goto('/admin/capsules')
  await page.getByRole('button', { name: 'Add capsule' }).click()
  await page.getByLabel('Title').fill(title)
  await page.getByRole('button', { name: 'Save' }).click()
  await page.getByRole('button', { name: title }).click()
  await page.getByLabel('What goes inside').fill(secret)
  await page.getByRole('button', { name: 'Seal it' }).click()
  await page.getByRole('dialog').last().getByRole('button', { name: 'Seal it' }).click()
  await expect(page.getByText(/^Sealed\. It opens/)).toBeVisible()

  await page.goto('/time-capsule')
  await expect(page.getByText(title)).toBeVisible()
  expect(await page.content()).not.toContain(secret)
  expect(await (await page.request.get('/api/admin/export')).text()).not.toContain(secret)
})

test('the relationship screen refuses a third parent', async ({ page }) => {
  await signIn(page, 'admin')
  await page.goto('/admin/relationships')
  await page.getByRole('button', { name: 'RamKishan', exact: true }).click()
  await page.getByRole('button', { name: 'Nishanth', exact: true }).click()
  await expect(page.getByText('This person already has two parents.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Link them' })).toBeDisabled()
})

test('pages opened before still open without a connection', async ({ page, context, errors }) => {
  await signIn(page, 'member')
  await page.goto('/members')
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.goto('/achievements')
  await page.goto('/members')
  await context.setOffline(true)
  await page.goto('/achievements')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Achievements')
  await page.goto('/recipes')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  expect(await page.title()).toMatch(/offline|signal|connection/i)
  await context.setOffline(false)
  errors.length = 0
})

for (const [name, theme, text] of [
  ['dark colours', 'dark', 'normal'],
  ['large text', 'light', 'large'],
  ['dark colours with large text', 'dark', 'large'],
]) {
  test(`${name} stay readable`, async ({ page }) => {
    test.setTimeout(120_000)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.addInitScript(
      ([theme, text]) => {
        localStorage.setItem('theme', theme as string)
        localStorage.setItem('text', text as string)
      },
      [theme, text],
    )
    await signIn(page, 'owner')
    for (const path of [
      '/about',
      '/home',
      '/members',
      '/members/adepu-laxmi',
      '/family-tree',
      '/events',
      '/fun',
      '/admin',
    ]) {
      await page.goto(path)
      await page.waitForLoadState('networkidle')
      const { violations } = await new AxeBuilder({ page }).withRules(['color-contrast']).analyze()
      expect
        .soft(
          violations.map(
            (v) => `${path}: ${v.nodes.map((n) => `${n.target} ${n.any[0]?.message}`).join(' | ')}`,
          ),
        )
        .toEqual([])
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      )
      expect.soft(overflow, path).toBeLessThanOrEqual(0)
    }
  })
}
