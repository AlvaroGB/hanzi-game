import { test, expect } from '@playwright/test';
import { freshGuest,completeOnboarding, expectToday } from './helpers.js';

test.describe('onboarding', () => {
  test.beforeEach(async ({ page }) => {
    await freshGuest(page);
  });

  test('welcome shows brand and rank ladder glimpse', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByText('Hanzi Samurai')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText('汉字侠')).toBeVisible();
    await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '1');
    // Rank ladder emblems are present on welcome
    await expect(page.getByText(/Snake|Alligator|memory/i).first()).toBeVisible();
  });

  test('three-step guest path lands on Today', async ({ page }) => {
    await completeOnboarding(page);
    await expectToday(page);
    await expect(page.getByRole('button', { name: /Continue studying|Review|Free practice|Smart Mix/i }).first()).toBeVisible();
  });

  test('back navigation works on skills step', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByText('Six skills')).toBeVisible();
    await page.getByRole('button', { name: 'Back' }).click();
    await expect(page.getByText('Hanzi Samurai')).toBeVisible();
    await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '1');
  });

  test('skills step lists six skills', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Continue' }).click();
    for (const skill of ['Recall', 'Reading', 'Listening', 'Production', 'Phonetics', 'Writing']) {
      await expect(page.getByText(skill, { exact: true }).first()).toBeVisible();
    }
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
    await page.goto('/');
    await expectToday(page);
  });
});

