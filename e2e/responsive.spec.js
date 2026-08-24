import { test, expect } from '@playwright/test';
import { seedOnboarded, goTab, expectToday } from './helpers.js';

test.describe('responsive layouts', () => {
  test('mobile 390px: hamburger-only chrome and navigation', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await seedOnboarded(page);
    await page.goto('/app/index.html');
    await expectToday(page);
    // No bottom tab bar on mobile — only the floating hamburger.
    await expect(page.getByRole('tab')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Menu' })).toBeVisible();
    // Navigate via hamburger → More sheet
    await goTab(page, 'Meanings');
    await expect(page.getByText(/Meanings|HSK|Word|Library/i).first()).toBeVisible({ timeout: 10_000 });
    await goTab(page, 'Today');
    await expectToday(page);
    // Content not clipped under the hamburger: ensure extra bottom padding on scroller.
    const padBottom = await page.evaluate(() => {
      const el = document.querySelector('.mn-scroll');
      return parseFloat(getComputedStyle(el).paddingBottom || '0');
    });
    expect(padBottom).toBeGreaterThanOrEqual(60);
  });

  test('desktop 1280px: Today layout loads', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await seedOnboarded(page);
    await page.goto('/app/index.html');
    await expectToday(page);
    // Section heads: Skills stays; Practice was renamed to "Today's path".
    await expect(page.locator('.mn-section-head', { hasText: 'Skills' })).toBeVisible();
    await expect(
      page.locator('.mn-section-head', { hasText: /Today.?s path|Practice/i }),
    ).toBeVisible();
    // Path entry always present on desktop Today
    await expect(page.getByRole('button', { name: /Smart Mix|Tone Gym|Continue studying/i }).first()).toBeVisible();
  });
});
