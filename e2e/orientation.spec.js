// Phones are portrait-only: a phone in landscape sees the rotate notice;
// tablets/desktop (any orientation) never do.
import { test, expect } from '@playwright/test';
import { seedStudiedGuest, expectToday } from './helpers.js';

test.describe('phone landscape', () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
  test('844x390 shows the rotate-your-phone message', async ({ page }) => {
    await seedStudiedGuest(page);
    await page.goto('/app/index.html');
    const gate = page.getByTestId('rotate-phone');
    await expect(gate).toBeVisible({ timeout: 15_000 });
    await expect(gate).toContainText('Rotate your phone');
    const box = await gate.boundingBox();
    expect(box.width).toBeGreaterThanOrEqual(843);
    expect(box.height).toBeGreaterThanOrEqual(389);
  });
});

test.describe('phone portrait', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test('390x844 does not show it', async ({ page }) => {
    await seedStudiedGuest(page);
    await page.goto('/app/index.html');
    await expectToday(page);
    await expect(page.getByTestId('rotate-phone')).toBeHidden();
  });
});

test.describe('tablet landscape', () => {
  test.use({ viewport: { width: 1180, height: 820 }, hasTouch: true, isMobile: true });
  test('1180x820 does not show it', async ({ page }) => {
    await seedStudiedGuest(page);
    await page.goto('/app/index.html');
    await expectToday(page);
    await expect(page.getByTestId('rotate-phone')).toBeHidden();
  });
});
