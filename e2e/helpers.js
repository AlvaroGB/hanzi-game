/**
 * Playwright helpers for Hanzi Samurai guest flows.
 * Prefer role/text selectors over brittle CSS.
 */
import { expect } from '@playwright/test';

/** Fresh guest: clear storage so onboarding appears. */
export async function freshGuest(page) {
  await page.addInitScript(() => {
    try {
      localStorage.clear();
      sessionStorage.clear();
    } catch {}
  });
}

/** Skip onboarding; land on Today with HSK 1 selected and short sessions. */
export async function seedOnboarded(page, { sessionLength = 8 } = {}) {
  await page.addInitScript(({ sessionLength: len }) => {
    try {
      localStorage.clear();
      localStorage.setItem('hanzi_onboarded', '1');
      localStorage.setItem('hanzi_session_length', String(len));
      localStorage.setItem('hanzi_daily_word_goal', '20');
      // Guest scope key (saveLoad GUEST_SAVE_KEY) + legacy key for safety.
      const save = JSON.stringify({
        version: 7,
        srsMap: {},
        stats: { gamesPlayed: 0, timePlayed: 0 },
        hskLevels: [1],
        timestamp: Date.now(),
      });
      localStorage.setItem('hanziSamurai_save_guest', save);
      localStorage.setItem('hanziSamurai_save', save);
    } catch {}
  }, { sessionLength });
}

/** Complete the 3-step onboarding (guest, skip sign-in). */
export async function completeOnboarding(page) {
  await page.goto('/');
  await expectHanziBrand(page);
  // Step 0 Welcome
  await page.getByRole('button', { name: 'Continue' }).click();
  // Step 1 Skills
  await expect(page.getByText('Six skills')).toBeVisible();
  await page.getByRole('button', { name: 'Continue' }).click();
  // Step 2 Sync — guest
  await expect(page.getByText(/Save your progress/i)).toBeVisible();
  await page.getByRole('button', { name: 'Skip for now' }).click();
  await expectToday(page);
}

/** Today screen is ready (page h1, not the nav tab or notification groups). */
export async function expectToday(page) {
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible({ timeout: 15_000 });
}

export async function expectHanziBrand(page) {
  await expect(page.getByText('Hanzi Samurai').first()).toBeVisible({ timeout: 15_000 });
}

export async function goTab(page, label) {
  // Prefer role=tab (sidebar / bottom nav); fall back to button.
  const tab = page.getByRole('tab', { name: label }).or(page.getByRole('button', { name: label })).first();
  await expect(tab).toBeVisible({ timeout: 10_000 });
  await tab.click();
}

export async function openSettings(page) {
  await page.getByRole('button', { name: 'Settings' }).click();
  // Prefer a unique section head (avoid .or() strict-mode when both match).
  await expect(page.locator('.mn-section-head', { hasText: 'About' })).toBeVisible({ timeout: 8_000 });
}

/**
 * Advance one study card. Handles intro / reveal-rate / self-graded MC-ish UIs.
 * Returns true if a card was advanced, false if session ended.
 */
export async function advanceStudyCard(page) {
  // Session complete?
  if (await page.getByText('Nice session').isVisible().catch(() => false)) {
    return false;
  }

  const showMeaning = page.getByRole('button', { name: 'Show meaning' });
  if (await showMeaning.isVisible().catch(() => false)) {
    await showMeaning.click();
    await page.getByRole('button', { name: 'Continue' }).click();
    return true;
  }

  const showAnswer = page.getByRole('button', { name: 'Show answer' });
  if (await showAnswer.isVisible().catch(() => false)) {
    await showAnswer.click();
    const good = page.getByRole('button', { name: 'Good' });
    await expect(good).toBeVisible({ timeout: 5_000 });
    await good.click();
    return true;
  }

  // Self-graded: try common MC tiles (options often are bare buttons with hanzi/english).
  // Prefer the Continue after grading, or click first large option in the card.
  const continueBtn = page.getByRole('button', { name: 'Continue' });
  if (await continueBtn.isVisible().catch(() => false)) {
    await continueBtn.click();
    return true;
  }

  // Pick first option-like control inside the stage (not Exit / nav).
  const stage = page.locator('.mn-stage, .mn-card-lg').first();
  const option = stage.locator('button.mn-row-tap, button.mn-pressable, button').filter({
    hasNotText: /Exit|Show|Continue|Again|Hard|Good|Easy|‹/,
  }).first();
  if (await option.isVisible().catch(() => false)) {
    await option.click();
    // Many MC cards need Continue after grade
    const cont = page.getByRole('button', { name: 'Continue' });
    if (await cont.isVisible({ timeout: 2_000 }).catch(() => false)) {
      await cont.click();
    }
    return true;
  }

  // Last resort: keyboard reveal + Good (reveal+rate modes)
  await page.keyboard.press('Space');
  const goodKb = page.getByRole('button', { name: 'Good' });
  if (await goodKb.isVisible({ timeout: 1_500 }).catch(() => false)) {
    await goodKb.click();
    return true;
  }

  return false;
}

/** Run up to `maxCards` through a Smart Mix / study session. */
export async function grindStudySession(page, { maxCards = 12 } = {}) {
  let advanced = 0;
  for (let i = 0; i < maxCards; i++) {
    if (await page.getByText('Nice session').isVisible().catch(() => false)) break;
    const ok = await advanceStudyCard(page);
    if (!ok) break;
    advanced += 1;
    await page.waitForTimeout(120);
  }
  return advanced;
}
