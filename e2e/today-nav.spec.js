import { test, expect } from '@playwright/test';
import { seedOnboarded,goTab,openSettings, openSettingsSection, expectToday } from './helpers.js';

test.describe('Today + navigation', () => {
  test.beforeEach(async ({ page }) => {
    await seedOnboarded(page);
    await page.goto('/');
    await expectToday(page);
  });

  test('Today hero shows cards studied and a study CTA', async ({ page }) => {
    // "X cards studied" was retired for the "Today · N / M cards" effort strip
    // a while back (see .mn-today-effort-label in Home.jsx) — this locator
    // hadn't been updated to match and was failing CI outright.
    await expect(page.getByText(/\d+\s*\/\s*\d+\s*cards?/i)).toBeVisible();
    // Primary path: hero CTA and/or Smart Mix / Tone Gym on Today's path
    const cta = page.getByRole('button', { name: /Continue studying|Review|Free practice|Smart Mix|Study|Tone Gym|Start session|Take today's path/i }).first();
    await expect(cta).toBeVisible();
  });

  test('Today path offers Tone Gym and/or Smart Mix', async ({ page }) => {
    const tone = page.getByRole('button', { name: /Tone Gym/i });
    const mix = page.getByRole('button', { name: /Smart Mix|^Study\b|Meet your first meanings/i });
    const hasTone = await tone.first().isVisible().catch(() => false);
    const hasMix = await mix.first().isVisible().catch(() => false);
    expect(hasTone || hasMix).toBeTruthy();
    // Section head for the path
    await expect(page.getByText(/Today.?s path|Practice/i).first()).toBeVisible();
  });

  test('Today path surfaces drills for new learners', async ({ page }) => {
    // Product tour strip ("What's inside") was removed; the live path is the
    // primary discovery surface for drills and ear training.
    await expect(
      page.getByRole('button', { name: /Tone Gym|Smart Mix|Study|Continue studying|Start session|Take today's path/i }).first(),
    ).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText(/Today.?s path|Practice/i).first()).toBeVisible();
  });

  test('bottom/side tabs: Meanings, Tales, Progress', async ({ page }) => {
    await goTab(page, 'Meanings');
    await expect(page.getByText(/Meanings|Words|HSK|Library/i).first()).toBeVisible({ timeout: 10_000 });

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
    // The legal links live inside the collapsed "Help & about" section.
    await openSettingsSection(page, 'Help & about');
    await expect(page.getByRole('link', { name: 'Terms of Service' }).first()).toBeVisible();
    await expect(page.getByRole('link', { name: 'Privacy Policy' }).first()).toBeVisible();
    const done = page.getByRole('button', { name: 'Done' });
    if (await done.isVisible().catch(() => false)) await done.click();
  });
});
