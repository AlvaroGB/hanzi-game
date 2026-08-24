import { test, expect } from '@playwright/test';

// Guest smoke — proves the minimal UI boots and the primary study path is reachable.
// Keep this free of auth / Stripe / AI keys so CI can run without secrets.

test.describe('guest smoke', () => {
  test('app loads and shows Today / study entry', async ({ page }) => {
    await page.goto('/app/index.html');
    // Onboarding or Today shell — either is a healthy boot.
    await expect(page.locator('body')).toBeVisible();
    // Brand or core chrome should appear within a few seconds.
    const brand = page.getByText(/DuōMiàn|多面|Study|Today|Welcome/i).first();
    await expect(brand).toBeVisible({ timeout: 15_000 });
  });

  test('privacy and terms pages are reachable', async ({ page }) => {
    await page.goto('/privacy.html');
    await expect(page.getByRole('heading', { name: /Privacy Policy/i })).toBeVisible();
    await page.goto('/terms.html');
    await expect(page.getByRole('heading', { name: /Terms of Service/i })).toBeVisible();
  });
});
