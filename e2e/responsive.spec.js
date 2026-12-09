import { test, expect } from '@playwright/test';
import { seedOnboarded, goTab, expectToday } from './helpers.js';

test.describe('responsive layouts', () => {
  test('mobile 390px: bottom tabs work', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await seedOnboarded(page);
    await page.goto('/app/index.html');
    await expectToday(page);
    await goTab(page, 'Meanings');
    await expect(page.getByText(/Meanings|HSK|Word|Library/i).first()).toBeVisible({ timeout: 10_000 });
    await goTab(page, 'Today');
    await expectToday(page);
  });

  test('desktop 1280px: Today layout loads', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await seedOnboarded(page);
    await page.goto('/app/index.html');
    await expectToday(page);
    // Section heads: the Skills radar column was replaced by the "Your drills"
    // grid; Practice was renamed to "Today's path".
    await expect(page.locator('.mn-section-head', { hasText: 'Your drills' })).toBeVisible();
    await expect(
      page.locator('.mn-section-head', { hasText: /Today.?s path|Practice/i }),
    ).toBeVisible();
    // Path entry always present on desktop Today
    await expect(page.getByRole('button', { name: /Smart Mix|Tone Gym|Continue studying|Take today.s path|Continue learning/i }).first()).toBeVisible();
  });
});
