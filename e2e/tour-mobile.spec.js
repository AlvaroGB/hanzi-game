import { test, expect } from '@playwright/test';
import { seedOnboarded } from './helpers.js';

test.describe('mobile tour can advance', () => {
  test('Next advances from step 1 on phone', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await seedOnboarded(page);
    // Trigger the guided tour on first app load.
    await page.addInitScript(() => {
      try { sessionStorage.setItem('hanzi_pending_app_tour', '1'); } catch {}
    });
    await page.goto('/app/index.html');
    // Step 1 appears
    await expect(page.getByRole('dialog').filter({ hasText: 'This is today' })).toBeVisible({ timeout: 10_000 });
    // Next advances to step 2 (Today’s path)
    await page.getByRole('button', { name: /Next|Let.?s go/i }).click();
    await expect(page.getByRole('dialog').filter({ hasText: /This is the plan|Today.?s path/i })).toBeVisible({ timeout: 10_000 });
  });
});

