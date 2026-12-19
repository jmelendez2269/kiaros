import { test, expect } from '@playwright/test'
import { clerk, setupClerkTestingToken } from '@clerk/testing/playwright'

// Requires the local Mara 2026 fixture. Leave all of her records untouched.
test('Mara can revisit a memory, inspect a comparison and browse December', async ({ page }) => {
  test.setTimeout(150_000)
  test.skip(process.env.NEXT_PUBLIC_SUPABASE_URL !== 'http://127.0.0.1:54321' ||
    !process.env.CLERK_SECRET_KEY?.startsWith('sk_test_'), 'Only run on local demo settings')
  await setupClerkTestingToken({ page })
  await page.goto('/sign-in')
  await clerk.signIn({ page, emailAddress: 'mara@example.com' })
  await page.goto('/insights?mockToday=2026-12-15')
  const sky = page.getByLabel('Choose a constellation')
  await expect(sky).toBeVisible({ timeout: 60_000 })
  await page.getByRole('button', { name: '30 days', exact: true }).click()
  await page.getByRole('button', { name: 'All time', exact: true }).click()
  await sky.selectOption({ label: 'Moon in Pisces' })
  const memory = page.getByRole('region', { name: 'Your patterns', exact: true })
    .getByRole('link', { name: /declined a second November deadline/i })
  await expect(memory).toHaveAttribute('href', /^\/journal\?entry=/)
  const discoveries = page.getByRole('region', { name: 'Discoveries' })
  await expect(discoveries).toContainText('4.5/5')
  await expect(discoveries).not.toContainText('Forecast connections')
  await discoveries.locator('summary').filter({ hasText: 'See check-ins' }).first().click()
  await expect(discoveries.getByText('Write about this', {exact: false}).first()).toBeVisible()
  await page.getByRole('button', { name: /December 2026/ }).click()
  await expect(page.getByRole('button', {name:'Close memories'})).toBeVisible()
  await expect(page.getByRole('heading',{name:'Your research'})).toBeVisible()
  await expect(page.getByRole('link',{name:/Compare forecasts covering this day/})).toBeVisible()
  await memory.click()
  await expect(page).toHaveURL(/journal\?entry=/, {timeout:30000})
})
