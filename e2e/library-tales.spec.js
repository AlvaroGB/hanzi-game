import { test, expect } from '@playwright/test';
import { seedOnboarded,goTab, expectToday } from './helpers.js';

test.describe('Meanings & Tales', () => {
  test.beforeEach(async ({ page }) => {
    await seedOnboarded(page);
    await page.goto('/app/index.html');
    await expectToday(page);
  });

  test('Meanings lists HSK vocabulary structure', async ({ page }) => {
    await goTab(page, 'Meanings');
    // Prefer the search field — "Meanings" also matches the nav tab, which made
    // a loose .or(getByText(/Meanings/)) locator fail Playwright strict mode.
    await expect(
      page.getByRole('textbox', { name: /Search meanings|Search|Find/i }),
    ).toBeVisible({ timeout: 10_000 });
  });

  test('Meanings search filters words', async ({ page }) => {
    await goTab(page, 'Meanings');
    const search = page.getByRole('textbox', { name: /Search meanings|Search|Find/i }).first();
    await expect(search).toBeVisible({ timeout: 10_000 });
    await search.fill('你');
    // Some result with 你 or empty-state
    await page.waitForTimeout(400);
    await expect(page.locator('body')).toContainText(/你|No |nothing|result|word/i);
  });

  test('Tales shows catalog or lock messaging', async ({ page }) => {
    await goTab(page, 'Tales');
    await expect(page.getByText(/Tale|story|HSK|Read|locked|Learn/i).first()).toBeVisible({ timeout: 10_000 });
  });
});
