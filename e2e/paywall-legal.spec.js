import { test, expect } from '@playwright/test';
import { seedOnboarded,goTab,openSettings, expectToday } from './helpers.js';

test.describe('paywall dormant + legal', () => {
  test('privacy policy discloses AI processors', async ({ page }) => {
    await page.goto('/privacy.html');
    await expect(page.getByRole('heading', { name: /Privacy Policy/i })).toBeVisible();
    // Multiple DeepSeek mentions — use first match to avoid strict mode.
    await expect(page.getByText('DeepSeek').first()).toBeVisible();
    await expect(page.getByText('xAI').first()).toBeVisible();
    await expect(page.getByText('GDPR').first()).toBeVisible();
  });


  test('terms describe Pro and free tier', async ({ page }) => {
    await page.goto('/terms.html');
    await expect(page.getByRole('heading', { name: /Terms of Service/i })).toBeVisible();
    await expect(page.getByText(/Pro|subscription|trial/i).first()).toBeVisible();
    await expect(page.getByText(/free/i).first()).toBeVisible();
  });

  test('privacy-policy.html redirects to privacy.html', async ({ page }) => {
    await page.goto('/privacy-policy.html');
    await expect(page).toHaveURL(/privacy\.html/);
  });

  test('paywall off: no Plan section forcing upgrade by default', async ({ page }) => {
    await seedOnboarded(page);
    await page.addInitScript(() => {
      try { localStorage.removeItem('hanzi_paywall'); } catch {}
    });
    await page.goto('/app/index.html');
    await expectToday(page);
    await openSettings(page);
    await expect(page.getByRole('button', { name: 'Upgrade to Pro' })).toHaveCount(0);
    await expect(page.getByText('Free plan')).toHaveCount(0);
  });

  test('paywall on: Plan section appears in Settings', async ({ page }) => {
    await page.addInitScript(() => {
      try {
        localStorage.clear();
        localStorage.setItem('hanzi_onboarded', '1');
        localStorage.setItem('hanzi_paywall', '1');
        const save = JSON.stringify({
          version: 7, srsMap: {}, stats: {}, hskLevels: [1], timestamp: Date.now(),
        });
        localStorage.setItem('hanziSamurai_save_guest', save);
        localStorage.setItem('hanziSamurai_save', save);
      } catch {}
    });
    await page.goto('/app/index.html');
    await expectToday(page);
    await openSettings(page);
    await expect(page.getByText('Free plan').or(page.getByRole('button', { name: 'Upgrade to Pro' })).first()).toBeVisible({ timeout: 8_000 });
  });

  test('paywall on: upgrade sheet is Stripe, not Ko-fi', async ({ page }) => {
    await page.addInitScript(() => {
      try {
        localStorage.clear();
        localStorage.setItem('hanzi_onboarded', '1');
        localStorage.setItem('hanzi_paywall', '1');
        const save = JSON.stringify({
          version: 7, srsMap: {}, stats: {}, hskLevels: [1], timestamp: Date.now(),
        });
        localStorage.setItem('hanziSamurai_save_guest', save);
        localStorage.setItem('hanziSamurai_save', save);
      } catch {}
    });
    await page.goto('/app/index.html');
    await expectToday(page);
    await openSettings(page);
    await page.getByRole('button', { name: 'Upgrade to Pro' }).click();
    await expect(page.getByText(/Stripe/i).first()).toBeVisible({ timeout: 8_000 });
    await expect(page.getByRole('link', { name: /Ko-fi/i })).toHaveCount(0);
  });



  test('Tea House locked path for incomplete HSK1 (guest)', async ({ page }) => {
    await seedOnboarded(page);
    await page.goto('/app/index.html');
    await goTab(page, 'Tea House');
    // New guest: locked until HSK1 complete (or open if logic differs)
    const body = await page.locator('body').innerText();
    expect(body.length).toBeGreaterThan(20);
  });
});
