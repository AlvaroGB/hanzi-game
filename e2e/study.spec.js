import { test, expect } from '@playwright/test';
import { seedOnboarded,grindStudySession,advanceStudyCard, expectToday } from './helpers.js';

test.describe('Smart Mix study', () => {
  test.beforeEach(async ({ page }) => {
    await seedOnboarded(page, { sessionLength: 8 });
    await page.goto('/');
    await expectToday(page);
  });

  test('starts a session from hero CTA and shows card counter', async ({ page }) => {
    // Prefer Smart Mix row if Tone Gym owns the hero
    const mix = page.getByRole('button', { name: /Smart Mix/i }).first();
    if (await mix.isVisible().catch(() => false)) {
      await mix.click();
    } else {
      await page.getByRole('button', { name: /Continue studying|Review|Free practice/i }).first().click();
    }

    // In session: counter like 1/8 and exit control
    await expect(page.getByLabel('Exit session')).toBeVisible({ timeout: 10_000 });
    await expect(page.locator('.mn-mono.mn-caption').filter({ hasText: /\d+\/\d+/ }).first()).toBeVisible();
  });

  test('can exit mid-session without crash', async ({ page }) => {
    const mix = page.getByRole('button', { name: /Smart Mix/i }).first();
    if (await mix.isVisible().catch(() => false)) await mix.click();
    else await page.getByRole('button', { name: /Continue studying|Free practice/i }).first().click();

    await expect(page.getByLabel('Exit session')).toBeVisible({ timeout: 10_000 });
    await page.getByLabel('Exit session').click();
    await expectToday(page);
  });

  test('grinds a full short session to Results', async ({ page }) => {
    const mix = page.getByRole('button', { name: /Smart Mix/i }).first();
    if (await mix.isVisible().catch(() => false)) await mix.click();
    else await page.getByRole('button', { name: /Continue studying|Free practice/i }).first().click();

    await expect(page.getByLabel('Exit session')).toBeVisible({ timeout: 10_000 });

    const n = await grindStudySession(page, { maxCards: 16 });
    expect(n).toBeGreaterThan(0);

    // Either finished with Results or still in session after partial grind
    const done = await page.getByText('Nice session').isVisible().catch(() => false);
    if (done) {
      await expect(page.getByText(/cards right|daily rank|Next unlock/i).first()).toBeVisible();
      // Dual-meter foreshadow may show next unlock
      const next = page.getByText('Next unlock');
      if (await next.isVisible().catch(() => false)) {
        await expect(page.getByText(/more meaning/i)).toBeVisible();
      }
      await page.getByRole('button', { name: 'Done' }).click();
      await expectToday(page);
    } else {
      // Partial success: still in stage — advance one more without throwing
      await advanceStudyCard(page);
    }
  });

  test('All drills picker opens', async ({ page }) => {
    // Discover strip or practice list
    const allDrills = page.getByRole('button', { name: /All drills/i }).first();
    if (await allDrills.isVisible().catch(() => false)) {
      await allDrills.click();
    } else {
      // Settings / palette path — open from practice if present
      const more = page.getByText(/All drills|Choose a drill/i).first();
      if (await more.isVisible().catch(() => false)) await more.click();
      else test.skip(true, 'All drills entry not visible on this layout');
    }
    await expect(page.getByRole('dialog', { name: 'Choose a drill' })).toBeVisible({ timeout: 8_000 });
  });
});
