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

  test('mobile 390px: Knowledge header actions do not touch', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await seedOnboarded(page);
    await page.goto('/app/index.html');
    await expectToday(page);
    await goTab(page, 'Knowledge');
    await expect(page.getByTestId('knowledge-tab-action').first()).toBeVisible({ timeout: 10_000 });
    const gap = await page.evaluate(() => {
      const el = document.querySelector('.mn-kn-head .mn-page-header-actions');
      const kids = el ? [...el.children] : [];
      if (kids.length < 2) return null;
      return kids[1].getBoundingClientRect().left - kids[0].getBoundingClientRect().right;
    });
    expect(gap).not.toBeNull();
    expect(gap).toBeGreaterThanOrEqual(6);
  });

  test('desktop 1280px: Today layout loads', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await seedOnboarded(page);
    await page.goto('/app/index.html');
    await expectToday(page);
    // Section heads are h2 titles ("Your drills" grid, "Today's path").
    await expect(page.getByRole('heading', { level: 2, name: /Your drills/i })).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: /Today.?s path/i })).toBeVisible();
    // Path entry always present on desktop Today
    await expect(page.getByRole('button', { name: /Smart Mix|Tone Gym|Continue studying|Take today.s path|Continue learning/i }).first()).toBeVisible();
  });
});

test.describe('tablet Today: drills catalogue', () => {
  test('820px portrait: Your drills is open by default; phone stays collapsed', async ({ page }) => {
    await page.setViewportSize({ width: 820, height: 1180 });
    await seedOnboarded(page);
    await page.goto('/app/index.html');
    await expectToday(page);
    await expect(page.locator('.mn-home-drills-section .mn-collapse-btn')).toContainText(/Hide/i);
    await expect(page.locator('.mn-home-drills-section .mn-drill-tile, .mn-home-drills-section [data-drill-id]').first()).toBeVisible();
  });

  test('390px phone: Your drills stays collapsed by default', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await seedOnboarded(page);
    await page.goto('/app/index.html');
    await expectToday(page);
    await expect(page.locator('.mn-home-drills-section .mn-collapse-btn')).toContainText(/Show/i);
  });
});
