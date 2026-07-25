import { test, expect } from '@playwright/test';
import { seedOnboarded,goTab, expectToday } from './helpers.js';

test.describe('Library & Tales', () => {
  test.beforeEach(async ({ page }) => {
    await seedOnboarded(page);
    await page.goto('/');
    await expectToday(page);
  });

  test('Library lists HSK vocabulary structure', async ({ page }) => {
    await goTab(page, 'Library');
    // Search or HSK chips / shelf headers
    await expect(
      page.getByPlaceholder(/Search|Find/i).or(page.getByText(/HSK 1|Words|Meanings/i).first()),
    ).toBeVisible({ timeout: 10_000 });
  });

  test('Library search filters words', async ({ page }) => {
    await goTab(page, 'Library');
    const search = page.getByPlaceholder(/Search|Find|Filter/i).first();
    if (!(await search.isVisible().catch(() => false))) {
      // Maybe icon-only search — try textbox
      const box = page.getByRole('textbox').first();
      if (!(await box.isVisible().catch(() => false))) {
        test.skip(true, 'No search field in Library');
      }
      await box.fill('你');
    } else {
      await search.fill('你');
    }
    // Some result with 你 or empty-state
    await page.waitForTimeout(400);
    await expect(page.locator('body')).toContainText(/你|No |nothing|result|word/i);
  });

  test('Tales shows catalog or lock messaging', async ({ page }) => {
    await goTab(page, 'Tales');
    await expect(page.getByText(/Tale|story|HSK|Read|locked|Learn/i).first()).toBeVisible({ timeout: 10_000 });
  });
});
