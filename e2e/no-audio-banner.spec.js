// The "No audio for this sentence" banner must never cover the pinned action dock
// (rating bar / Continue) on phones. Localhost + fresh isolated guest only.
import { test, expect } from '@playwright/test';
import { seedStudiedGuest, launchFocusedDrill, expectToday } from './helpers.js';
import { HEADER_DRILLS } from './drillHeaderDrills.js';

test.use({ viewport: { width: 390, height: 844 } });

test('no-audio banner sits above the pinned dock, never over it', async ({ page, baseURL }) => {
  expect(new URL(baseURL).hostname).toMatch(/^(localhost|127\.0\.0\.1)$/);
  await seedStudiedGuest(page, { sessionLength: 4, studiedCount: 80 });
  await page.addInitScript(() => {
    localStorage.setItem('hanzi_words_studied', '2000');
    // Force "no audio": no recorded audio, no speech synthesis.
    try { Object.defineProperty(window, 'speechSynthesis', { value: undefined, configurable: true }); } catch { /* ignore */ }
  });
  await page.route(/\/audio\/|\/api\/tts/, (r) => r.abort());
  await page.goto('/app/index.html');
  await expectToday(page);
  await launchFocusedDrill(page, HEADER_DRILLS.find((x) => x.id === 'sentence-shadow'));
  await page.getByRole('button', { name: 'Play sentence' }).first().click({ timeout: 8000 });
  const banner = page.getByTestId('no-audio-banner');
  await expect(banner).toBeVisible({ timeout: 8000 });
  await page.getByRole('button', { name: 'Show answer' }).click({ timeout: 8000 });
  const dock = page.locator('.mn-stage-foot [data-rating-bar]');
  await expect(dock).toBeVisible({ timeout: 6000 });
  await page.waitForTimeout(900); // banner re-measures after the dock grows
  await expect(banner).toBeVisible();
  const [b, d] = await Promise.all([banner.boundingBox(), page.locator('.mn-stage-foot').boundingBox()]);
  expect(b.y + b.height, 'banner bottom must be above the dock top').toBeLessThanOrEqual(d.y + 1);
  // No dock button's centre is hit by the banner (or anything outside the dock).
  const covered = await page.evaluate(() => [...document.querySelectorAll('.mn-stage-foot button')].filter((el) => {
    if (!el.getClientRects().length) return false;
    const r = el.getBoundingClientRect();
    const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    return !top || !!top.closest('[data-testid="no-audio-banner"]') || !top.closest('.mn-stage-foot');
  }).length);
  expect(covered).toBe(0);
});
