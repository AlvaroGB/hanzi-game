import { test, expect } from '@playwright/test';
import { freshGuest, expectToday } from './helpers.js';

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

  test('guest Continue lands on the Meet card', async ({ page }) => {
    await page.goto('/app/index.html');
    await expect(page.getByText('DuōMiàn').first()).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText('你')).toBeVisible();
    await page.getByRole('button', { name: 'Continue' }).click();
    // Should land on the first Meet card (audio-first, then reveal character),
    // not the Today screen and not the Google sign-in gate.
    const showCharacter = page.getByRole('button', { name: /Show the character/i }).first();
    await expect(showCharacter).toBeVisible({ timeout: 12_000 });
    await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Sign in with Google/i })).toHaveCount(0);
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
