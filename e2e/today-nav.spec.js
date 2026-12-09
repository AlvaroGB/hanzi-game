import { test, expect } from '@playwright/test';
import { seedOnboarded,goTab,openSettings, openSettingsSection, expectToday } from './helpers.js';

test.describe('Today + navigation', () => {
  test.beforeEach(async ({ page }) => {
    await seedOnboarded(page);
    await page.goto('/app/index.html');
    await expectToday(page);
  });

  test('Today hero shows cards studied and a study CTA', async ({ page }) => {
    // Hero effort strip: aria-label "Today's cards", count is "N/M" (word "cards"
    // lives on the label, not the meter).
    await expect(page.getByLabel(/Today.?s cards/i)).toBeVisible();
    await expect(page.locator('.mn-today-effort-count')).toHaveText(/\d+\s*\/\s*\d+/);
    // Primary path: hero CTA and/or Smart Mix / Tone Gym on Today's path
    const cta = page.getByRole('button', { name: /Continue studying|Review|Free practice|Smart Mix|Study|Tone Gym|Start session|Take today's path/i }).first();
    await expect(cta).toBeVisible();
  });

  test('Today path offers Tone Gym and/or Smart Mix', async ({ page }) => {
    const show = page.locator('.mn-home-path-section').getByRole('button', { name: /^Show$/ });
    if (await show.isVisible().catch(() => false)) await show.click();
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
    const knowledge = page.getByRole('tab', { name: 'Knowledge' });
    if (await knowledge.isVisible().catch(() => false)) {
      await knowledge.click();
      await expect(page.getByText(/Meanings|Words|HSK|Library/i).first()).toBeVisible({ timeout: 10_000 });
    } else {
      await goTab(page, 'Meanings');
      await expect(page.getByText(/Meanings|Words|HSK|Library/i).first()).toBeVisible({ timeout: 10_000 });
    }

    const practice = page.getByRole('tab', { name: 'Practice' });
    if (await practice.isVisible().catch(() => false)) {
      await practice.click();
      await expect(page.getByText(/Tales|story|Read|locked|HSK/i).first()).toBeVisible({ timeout: 10_000 });
    } else {
      await goTab(page, 'Tales');
      await expect(page.getByText(/Tales|story|Read|locked|HSK/i).first()).toBeVisible({ timeout: 10_000 });
    }

    await goTab(page, 'Progress');
    await expect(page.getByText(/Progress|Studied|Streak|Skills/i).first()).toBeVisible({ timeout: 10_000 });

    await goTab(page, 'Today');
    await expectToday(page);
  });

  test('Knowledge chrome switches Meanings, Characters, Sounds, Grammar', async ({ page }) => {
    const knowledge = page.getByRole('tab', { name: 'Knowledge' });
    if (await knowledge.isVisible().catch(() => false)) {
      await knowledge.click();
    } else {
      await goTab(page, 'Meanings');
    }
    const lenses = page.getByTestId('knowledge-lenses');
    await expect(lenses).toBeVisible({ timeout: 10_000 });
    await expect(lenses.getByRole('tab', { name: 'Meanings' })).toHaveAttribute('aria-selected', 'true');

    await lenses.getByRole('tab', { name: 'Characters' }).click();
    await expect(page.getByTestId('char-grid')).toBeVisible({ timeout: 10_000 });
    await expect(page.getByTestId('knowledge-lenses').getByRole('tab', { name: 'Characters' }))
      .toHaveAttribute('aria-selected', 'true');

    await page.getByTestId('knowledge-lenses').getByRole('tab', { name: 'Sounds' }).click();
    await expect(page.getByText(/All possible syllables|Tone gym|Your ear/i).first())
      .toBeVisible({ timeout: 10_000 });

    await page.getByTestId('knowledge-lenses').getByRole('tab', { name: 'Grammar' }).click();
    await expect(page.locator('#mn-grammar-hsk-filter')).toBeVisible({ timeout: 10_000 });
  });

  test('Tea House is reachable (may be locked for new guests)', async ({ page }) => {
    await goTab(page, 'Tea House');
    // Locked state or chat UI — either is healthy
    await expect(
      page.getByText(/Tea House|Yun|chat|HSK 1|locked|Pro|friend/i).first(),
    ).toBeVisible({ timeout: 10_000 });
  });

  test('phone 390: More sheet opens Settings and is not a dead end', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const more = page.getByRole('tab', { name: 'More' });
    await expect(more).toBeVisible();
    await more.click();
    const sheet = page.getByRole('dialog', { name: 'More' });
    await expect(sheet).toBeVisible();
    const settings = sheet.getByRole('button', { name: 'Settings' });
    await expect(settings).toBeVisible();
    await settings.scrollIntoViewIfNeeded();
    await expect(settings).toBeInViewport();
    await settings.click();
    await expect(page.locator('.mn-set-head', { hasText: 'Help & about' })).toBeVisible({ timeout: 8_000 });
    const done = page.getByRole('button', { name: 'Done' });
    if (await done.isVisible().catch(() => false)) await done.click();
    await expectToday(page);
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
