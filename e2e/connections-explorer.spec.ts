import { test, expect } from '@playwright/test'
import { clerk, setupClerkTestingToken } from '@clerk/testing/playwright'
test('Mara can trace a journal to sky details, chapters, research and forecast comparisons', async ({
  page,
}) => {
  test.setTimeout(210000)
  test.skip(
    process.env.NEXT_PUBLIC_SUPABASE_URL !== 'http://127.0.0.1:54321' ||
      !process.env.CLERK_SECRET_KEY?.startsWith('sk_test_'),
    'Local demo only',
  )
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(new URL(page.url()).pathname + ' ' + e.message.slice(-1500)))
  page.setDefaultTimeout(20000)
  await setupClerkTestingToken({ page })
  await page.goto('/sign-in')
  await clerk.signIn({ page, emailAddress: 'mara@example.com' })
  await page.setViewportSize({ width: 390, height: 844 })
  const button = (name: string | RegExp) =>
    page.getByRole('button', { name, exact: typeof name === 'string' })
  const fits = () =>
    expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.goto('/insights/connections', { timeout: 60000 })
  await expect(page.getByRole('heading', { name: /The Thursday call/ })).toBeVisible({ timeout: 60000 })
  await fits()
  await button('Record a moment').click()
  await page.getByRole('radio', { name: /chapter/i }).check()
  await button('Cancel').click()
  await button('Year in review').click()
  await button('Dec 2026').click()
  await expect(page.getByText(/284 moments/)).toBeVisible()
  await fits()
  await button('All connections').click()
  await button('Explore this memory').click()
  await button(/Add connection/).click()
  const search = page.getByRole('searchbox', { name: 'Search library' })
  await search.fill('no-such-matching-moment')
  await expect(search).toBeVisible()
  await button(/^Compare skies/).click()
  await expect(page.getByText(/16 shared transits/)).toBeVisible()
  await button('Astrologer view').click()
  await expect(page.getByText(/Earlier · .*°/).first()).toBeVisible()
  await fits()
  await button('30+ days apart').click()
  await button(/^Linked · 3/).click()
  await button(/Conversation linked to/).click()
  await expect(page.getByText(/Friday at the press/).first()).toBeVisible()
  await page
    .getByRole('navigation', { name: 'Memory trail' })
    .getByRole('button', { name: /Thursday call/ })
    .click()
  await button(/^Discover ·/).click()
  await button(/Study.*half an hour making art/).click()
  await page.getByRole('link', { name: /Open Study/ }).click()
  await button(/Results/)
    .first()
    .click()
  await fits()
  await page.goto('/forecasts/compare?day=2026-12-15', { timeout: 60000 })
  await button('Explore').click()
  await expect(page.getByRole('region', { name: 'Forecast story map' })).toBeVisible()
  await button('Timeline').click()
  await fits()
  expect(errors).toEqual([])
})
