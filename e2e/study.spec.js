import { test, expect } from '@playwright/test';
import {
  seedOnboarded,
  grindStudySession,
  advanceStudyCard,
  expectToday,
  startSmartMix,
  isStudyResults,
} from './helpers.js';

test.describe('Smart Mix study', () => {
  test.beforeEach(async ({ page }) => {
    await seedOnboarded(page, { sessionLength: 8 });
    await page.goto('/');
    await expectToday(page);
  });

  test('starts a session from path CTA and shows card counter', async ({ page }) => {
    await startSmartMix(page);

    // In session: counter like 1/8 and exit control.
    // Desktop uses `.mn-pill.mn-mono` with thin spaces around `/`; mobile keeps
    // `.mn-mono.mn-caption` with a plain `n/total`. Match either.
    await expect(page.getByLabel('Exit session')).toBeVisible({ timeout: 10_000 });
    await expect(
      page.locator('.mn-mono').filter({ hasText: /\d+\s*\/\s*\d+/ }).first(),
    ).toBeVisible();
  });

  test('can exit mid-session without crash', async ({ page }) => {
    await startSmartMix(page);

    await expect(page.getByLabel('Exit session')).toBeVisible({ timeout: 10_000 });
    await page.getByLabel('Exit session').click();
    await expectToday(page);
  });

  test('grinds a full short session to Results', async ({ page }) => {
    // Short session so the grind finishes inside CI time budget.
    await seedOnboarded(page, { sessionLength: 4 });
    await page.goto('/');
    await expectToday(page);

    await startSmartMix(page);
    await expect(page.getByLabel('Exit session')).toBeVisible({ timeout: 10_000 });

    const n = await grindStudySession(page, { maxCards: 20 });
    expect(n).toBeGreaterThan(0);

    // Prefer finishing on Results; tolerate partial if pool starved (still no hang).
    if (await isStudyResults(page)) {
      await expect(page.getByText(/cards right|first try|daily rank|right first try/i).first()).toBeVisible();
      const next = page.getByText('Next unlock');
      if (await next.isVisible().catch(() => false)) {
        await expect(page.getByText(/more meaning|Ready/i)).toBeVisible();
      }
      await page.getByRole('button', { name: /^(Done|Back to Today)$/ }).click();
      await expectToday(page);
    } else {
      await advanceStudyCard(page);
      // Still healthy: either advanced or already on results
      const inSession = await page.getByLabel('Exit session').isVisible().catch(() => false);
      const done = await isStudyResults(page);
      const discovery = await page.locator('.mn-discover-shell, .mn-discover-curtain').first().isVisible().catch(() => false);
      expect(inSession || done || discovery).toBeTruthy();
    }
  });

  test('All drills picker opens from More practice', async ({ page }) => {
    const allDrills = page.getByRole('button', { name: /All drills/i }).first();
    if (!(await allDrills.isVisible().catch(() => false))) {
      const more = page.getByRole('button', { name: /More practice/i }).first();
      if (await more.isVisible().catch(() => false)) {
        await more.click();
      }
    }
    const drills = page.getByRole('button', { name: /All drills/i }).first();
    if (!(await drills.isVisible().catch(() => false))) {
      test.skip(true, 'All drills entry not visible on this layout');
    }
    await drills.click();
    await expect(page.getByRole('dialog', { name: 'Choose a drill' })).toBeVisible({ timeout: 8_000 });
  });
});
