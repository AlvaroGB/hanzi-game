import { test, expect } from '@playwright/test';
import { seedOnboarded,goTab,openSettings, expectToday } from './helpers.js';

test.describe('Today + navigation', () => {
  test.beforeEach(async ({ page }) => {
    await seedOnboarded(page);
    await page.goto('/');
    await expectToday(page);
  });

  test('Today hero shows cards studied and a study CTA', async ({ page }) => {
    await expect(page.getByText(/cards studied|card studied/i)).toBeVisible();
    // Primary path: hero CTA and/or Smart Mix / Tone Gym on Today's path
    const cta = page.getByRole('button', { name: /Continue studying|Review|Free practice|Smart Mix|Tone Gym/i }).first();
    await expect(cta).toBeVisible();
  });

  test('Today path offers Tone Gym and/or Smart Mix', async ({ page }) => {
    const tone = page.getByRole('button', { name: /Tone Gym/i });
    const mix = page.getByRole('button', { name: /Smart Mix/i });
    const hasTone = await tone.first().isVisible().catch(() => false);
    const hasMix = await mix.first().isVisible().catch(() => false);
    expect(hasTone || hasMix).toBeTruthy();
    // Section head for the path
    await expect(page.getByText(/Today.?s path|Practice/i).first()).toBeVisible();
  });

  test('Discover strip offers product surfaces for new learners', async ({ page }) => {
    const strip = page.locator('[data-discover-strip="1"]');
    await expect(strip).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText("What's inside")).toBeVisible();
    await expect(page.getByRole('button', { name: /Sentence Bloom/i }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: /Tone Gym/i }).first()).toBeVisible();
    await page.getByRole('button', { name: /Hide what's inside/i }).click();
    await expect(strip).toBeHidden();
  });




  test('bottom/side tabs: Library, Tales, Progress', async ({ page }) => {
    await goTab(page, 'Library');
    await expect(page.getByText(/Library|Words|HSK/i).first()).toBeVisible({ timeout: 10_000 });

    await goTab(page, 'Tales');
    await expect(page.getByText(/Tales|story|Read|locked|HSK/i).first()).toBeVisible({ timeout: 10_000 });

    await goTab(page, 'Progress');
    await expect(page.getByText(/Progress|Studied|Streak|Skills/i).first()).toBeVisible({ timeout: 10_000 });

    await goTab(page, 'Today');
    await expectToday(page);
  });

  test('Tea House is reachable (may be locked for new guests)', async ({ page }) => {
    await goTab(page, 'Tea House');
    // Locked state or chat UI — either is healthy
    await expect(
      page.getByText(/Tea House|Yun|chat|HSK 1|locked|Pro|friend/i).first(),
    ).toBeVisible({ timeout: 10_000 });
  });

  test('Settings opens with plan/about links', async ({ page }) => {
    await openSettings(page);
    await expect(page.getByRole('link', { name: 'Terms of Service' }).first()).toBeVisible();
    await expect(page.getByRole('link', { name: 'Privacy Policy' }).first()).toBeVisible();
    const done = page.getByRole('button', { name: 'Done' });
    if (await done.isVisible().catch(() => false)) await done.click();
  });
});
