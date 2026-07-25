import { test, expect } from '@playwright/test';
import { seedOnboarded,goTab, expectToday } from './helpers.js';

test.describe('responsive layouts', () => {
  test('mobile 390px: bottom tabs work', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await seedOnboarded(page);
    await page.goto('/');
    await expectToday(page);
    await goTab(page, 'Library');
    await expect(page.getByText(/Library|HSK|Word/i).first()).toBeVisible({ timeout: 10_000 });
    await goTab(page, 'Today');
    await expectToday(page);
  });

  test('desktop 1280px: Today layout loads', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await seedOnboarded(page);
    await page.goto('/');
    await expectToday(page);
    await expect(page.locator('.mn-section-head', { hasText: 'Skills' })).toBeVisible();
    await expect(page.locator('.mn-section-head', { hasText: 'Practice' })).toBeVisible();
  });
});
