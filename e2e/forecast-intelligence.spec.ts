import { test, expect } from '@playwright/test'
import { clerk, setupClerkTestingToken } from '@clerk/testing/playwright'
test('Mara explores forecasts and previews an import', async ({ page }) => {
  test.setTimeout(210000)
  test.skip(
    process.env.NEXT_PUBLIC_SUPABASE_URL !== 'http://127.0.0.1:54321' ||
      !process.env.CLERK_SECRET_KEY?.startsWith('sk_test_'),
    'Local demo only',
  )
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(new URL(page.url()).pathname + ' ' + e.message.slice(-1500)))
  page.setDefaultTimeout(60000)
  await setupClerkTestingToken({ page })
  await page.goto('/sign-in')
  await clerk.signIn({ page, emailAddress: 'mara@example.com' })
  await page.setViewportSize({ width: 390, height: 844 })
  const button = (name: string | RegExp) =>
    page.getByRole('button', { name, exact: typeof name === 'string' })
  const fits = () =>
    expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)

  await page.goto('/forecasts/compare?day=2026-12-15&span=Week')
  await expect(page.getByRole('heading', { name: /three-day contract/i })).toBeVisible({ timeout: 60000 })
  await fits()
  const discoveries = page.getByRole('region', { name: 'Discoveries' })
  await expect(discoveries.getByText(/Friday at the press/i)).toBeVisible()
  if (await button('Keep').isVisible()) {
    await button('Keep').click()
    await expect(button('Kept')).toBeEnabled({ timeout: 30000 })
    await page.reload()
    await expect(button('Kept')).toBeEnabled({ timeout: 30000 })
    for (const action of ['Hide', 'Revisit in 7 days']) {
      await button(action).click()
      await expect(button('Undo')).toBeEnabled({ timeout: 30000 })
      await button('Undo').click()
      await expect(button('Kept')).toBeEnabled({ timeout: 30000 })
    }
    await button('Kept').click()
    await expect(button('Keep')).toBeEnabled({ timeout: 30000 })
  }
  await button('Next discovery').click()
  await expect(discoveries.getByText(/^2 of /)).toBeVisible()
  await button('Previous discovery').click()
  for (const [span, title] of [
    ['Day', /Your day/i],
    ['Month', /What kept coming up/i],
    ['Year', /Your year in forecasts/i],
    ['Week', /three-day contract/i],
  ] as const) {
    await page
      .getByRole('navigation', { name: 'Comparison period' })
      .getByRole('link', { name: span, exact: true })
      .click()
    await expect(discoveries.getByText(title).first()).toBeVisible({ timeout: 60000 })
    await fits()
  }
  await button('Explore this story').click()
  await expect(page.getByRole('region', { name: 'Forecast story map' })).toBeVisible()
  await fits()
  await button(/Mina Lark/).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await button('My life').click()
  await expect(page.getByRole('heading', { name: /My saved connections/ })).toBeVisible()
  await expect(button(/^Suggested connections/)).toHaveAttribute('aria-expanded', 'false')
  await button('Reflect').click()
  await button(/^Use a memory/).click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /three-day contract/i })
    .first()
    .click()
  await expect(page.getByPlaceholder('Start with what you remember.')).toHaveValue(/three-day contract/i)
  await expect(page.getByText('1 · What happened in your life?')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await button('More maps').click()
  await button(/^Matrix/).click()
  await expect(page.getByRole('table')).toBeVisible()
  await fits()
  await button(/^Constellation/).click()
  await fits()
  await button('My chart').click()
  await expect(page.getByText(/Study this influence/).first()).toBeVisible()
  await button('Timeline').click()
  await expect(page.getByRole('heading', { name: 'Your timeline' })).toBeVisible()
  await button('Reviews').click()
  await expect(page.getByRole('link', { name: /year in review/ })).toBeVisible()
  await button('Forecasts').click()
  await page
    .getByRole('group', { name: 'Choose an astrologer' })
    .getByRole('button', { name: /Mina Lark/ })
    .click()
  await expect(page.getByRole('link', { name: /See all from/ })).toBeVisible()
  await fits()
  await button('All astrologers').click()
  await button('Coverage timeline').click()
  await expect(page.getByRole('dialog', { name: 'Forecast coverage' })).toBeVisible()
  await page.keyboard.press('Escape')
  await button('Monthly 2').click()
  await button(/^Select Mina Lark.*for comparison/).click()
  await button(/^Select Sol Arden.*for comparison/).click()
  await expect(button('Compare 2')).toBeInViewport()
  await button('Compare 2').click()
  const pair = page.getByRole('dialog', { name: 'Side by side' })
  await expect(pair.getByText(/steady offer/i)).toBeVisible()
  await expect(pair.getByText(/protect Friday/i)).toBeVisible()
  await expect(pair.getByText(/three-day contract/i)).toBeVisible()
  await expect(pair.getByText(/turn down extra work/i)).toBeVisible()
  await expect.poll(() => pair.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
  await button('My chart that day →').click()
  await expect(page.getByRole('dialog', { name: /My chart/ })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(pair).toBeVisible()
  await pair.getByRole('link', { name: /Explore these forecasts/ }).click()
  await expect(page.getByRole('region', { name: 'Forecast story map' })).toBeVisible()
  await page.getByRole('link', { name: /Show all forecasts/ }).click()
  await expect(button('Monthly 2')).toBeVisible()
  await page
    .getByRole('navigation', { name: 'Comparison period' })
    .getByRole('link', { name: 'Month', exact: true })
    .click()
  await expect(page).toHaveURL(/span=Month#sources/)
  await expect(button('Search forecasts')).toBeVisible()
  await button('Search forecasts').click()
  await page.getByLabel('Search your forecast library').fill('protect Friday')
  await button('Search').click()
  await page
    .getByRole('dialog')
    .getByRole('link', { name: /Sol Arden.*A choice for January/i })
    .first()
    .click()
  const reader = page.getByRole('dialog', { name: 'Forecast', exact: true })
  await expect(reader.locator('mark')).toBeVisible({ timeout: 30000 })
  await page.keyboard.press('Escape')
  await expect(button('Search forecasts')).toBeVisible()
  await fits()
  await page.getByRole('link', { name: 'Import forecast' }).click()
  const field = page.getByLabel('Paste or check the forecast text')
  await field.fill('Work will require patience.')
  await expect(page.getByText('#work', { exact: true })).toBeVisible()
  await field.fill('')
  await page.getByLabel(/Upload a transcript/).setInputFiles({
    name: 'demo.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('You might need more rest.'),
  })
  await expect(field).toHaveValue('You might need more rest.')
  await expect(page.getByText('#rest', { exact: true })).toBeVisible()
  await fits()
  expect(errors).toEqual([])
})
