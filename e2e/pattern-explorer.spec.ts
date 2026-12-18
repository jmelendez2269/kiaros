import { test, expect } from '@playwright/test'
import { clerk, setupClerkTestingToken } from '@clerk/testing/playwright'
test('Mara can trace a pattern to memories and research', async ({ page }) => {
  test.setTimeout(180000)
  test.skip(
    process.env.NEXT_PUBLIC_SUPABASE_URL !== 'http://127.0.0.1:54321' ||
      !process.env.CLERK_SECRET_KEY?.startsWith('sk_test_'),
    'Local demo only',
  )
  await setupClerkTestingToken({ page })
  await page.goto('/sign-in')
  await clerk.signIn({ page, emailAddress: 'mara@example.com' })
  await page.goto('/insights?mockToday=2026-12-15')
  await page
    .getByLabel('Choose a constellation')
    .selectOption({ label: 'Moon in Pisces' }, { timeout: 60000 })
  await page.getByRole('link', { name: /Explore this pattern/ }).click()
  const detail = page.locator('article[id^="pattern-"]')
  await expect(detail.getByRole('heading', { name: 'Moon in Pisces' })).toBeVisible({ timeout: 60000 })
  await expect(detail).toContainText('3/4 yes')
  await expect(detail).toContainText('22/60 yes')
  await detail.locator('summary').filter({ hasText: 'second November deadline' }).click()
  await expect(detail.getByRole('link', { name: 'Read full entry →' })).toHaveAttribute(
    'href',
    /journal\?entry=/,
  )
  await detail.getByRole('button', { name: 'Curious' }).click()
  await page.reload()
  await expect(detail.getByRole('button', { name: 'Curious' })).toHaveAttribute('aria-pressed', 'true')
  await detail.getByRole('button', { name: 'Curious' }).click()
  await detail
    .locator('summary')
    .filter({ hasText: /Returns/ })
    .click()
  await detail.getByRole('checkbox').check()
  const got = page.waitForEvent('download')
  await detail.getByText('Download calendar event').click()
  expect((await got).suggestedFilename()).toMatch(/\.ics$/)
  await page.getByRole('button', { name: /When did I set boundaries/ }).click()
  await expect(page.getByText(/^[1-9]\d* matching records/)).toBeVisible()
  await page.getByText('Clear search').click()
  await page.setViewportSize({ width: 390, height: 844 })
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  await page.getByRole('button', { name: /Mercury retrograde.*entries/i }).click()
  await expect(detail.getByRole('heading', { name: 'Mercury retrograde' })).toBeVisible()
})
