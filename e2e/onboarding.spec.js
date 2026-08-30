import { test, expect } from '@playwright/test';
import { freshGuest, completeOnboarding, expectToday } from './helpers.js';

test.describe('onboarding', () => {
  test.beforeEach(async ({ page }) => {
    await freshGuest(page);
  });

  test('welcome shows brand and a first spoken word', async ({ page }) => {
    await page.goto('/app/index.html');
    await expect(page.getByText('DuōMiàn').first()).toBeVisible({ timeout: 15_000 });
    // BrandMark SVG also paints 多面 (aria-hidden); the visible caption is the callout.
    await expect(page.locator('.mn-callout', { hasText: '多面' })).toBeVisible();
    await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '1');
    await expect(page.getByText('你')).toBeVisible();
    await expect(page.getByText(/nǐ/i)).toBeVisible();
    // First tap should play one word — exercise the pronunciation button.
    const playBtn = page.getByRole('button', { name: /Play pronunciation: 你/i }).first();
    await expect(playBtn).toBeVisible();
    await playBtn.click();
    await expect(page.getByText('Six skills')).toHaveCount(0);
  });

  test('two-step guest path lands on Today', async ({ page }) => {
    await completeOnboarding(page);
    await expectToday(page);
    await expect(page.getByRole('button', { name: /Take today's path|Study|Tone Gym/i }).first()).toBeVisible();
    await expect(page.getByText('Your first session starts HSK 1')).toBeVisible();
  });

  test('back navigation works on the start-choice step', async ({ page }) => {
    await page.goto('/app/index.html');
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByText('Where to begin')).toBeVisible();
    await page.getByRole('button', { name: 'Back' }).click();
    await expect(page.getByText('DuōMiàn').first()).toBeVisible();
    await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '1');
  });

  test('begin step can hand off to the ear path', async ({ page }) => {
    await page.goto('/app/index.html');
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByText('Where to begin')).toBeVisible();
    await page.getByRole('radio', { name: /Start with tones/i }).click();
    await expect(page.getByRole('button', { name: /Warm up the ear/i })).toBeVisible();
  });

  test('returning guest with onboarded flag skips intro', async ({ page }) => {
    await page.addInitScript(() => {
      const save = JSON.stringify({
        version: 7, srsMap: {}, stats: {}, hskLevels: [1], timestamp: Date.now(),
      });
      localStorage.setItem('hanzi_onboarded', '1');
      localStorage.setItem('hanziSamurai_save_guest', save);
      localStorage.setItem('hanziSamurai_save', save);
    });
    await page.goto('/app/index.html');
    await expectToday(page);
  });
});
