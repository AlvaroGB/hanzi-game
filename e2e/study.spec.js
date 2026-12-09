import { test, expect } from '@playwright/test';
import {
  seedOnboarded,
  seedStudiedGuest,
  grindStudySession,
  advanceStudyCard,
  expectToday,
  startSmartMix,
  isStudyResults,
  dismissDrillIntroCurtain,
  openAllDrills,
  readDailyCardCount,
  readPathDone,
} from './helpers.js';

/**
 * SessionCrest renders a visible "n of total" counter beside the progress
 * track (`.mn-session-crest-count`). Assert it is visible and that both
 * numbers parse, with 1 <= n <= total.
 */
async function expectSessionCounter(page) {
  const COUNTER = /^\s*(\d+)\s+of\s+(\d+)\s*$/;
  const counter = page.locator('.mn-session-crest-count').filter({ hasText: COUNTER }).first();
  await expect(counter).toBeVisible();
  const [, current, total] = (await counter.textContent()).match(COUNTER);
  expect(Number(total)).toBeGreaterThan(0);
  expect(Number(current)).toBeGreaterThanOrEqual(1);
  expect(Number(current)).toBeLessThanOrEqual(Number(total));
}

test.describe('Smart Mix study', () => {
  test.beforeEach(async ({ page }) => {
    await seedOnboarded(page, { sessionLength: 8 });
    await page.goto('/app/index.html');
    await expectToday(page);
  });

  test('starts a session from path CTA and shows card counter', async ({ page }) => {
    await startSmartMix(page);

    // In session: exit control and the SessionCrest counter ("1 of 8").
    await expect(page.getByLabel('Exit session')).toBeVisible({ timeout: 10_000 });
    await expectSessionCounter(page);
  });

  test('can exit mid-session without crash', async ({ page }) => {
    await startSmartMix(page);

    await expect(page.getByLabel('Exit session')).toBeVisible({ timeout: 10_000 });
    await page.getByLabel('Exit session').click();
    await expectToday(page);
  });

  test('advances a bounded Smart Mix sitting without crash', async ({ page }) => {
    // 8 is the shortest valid Settings session length.
    await seedOnboarded(page, { sessionLength: 8 });
    await page.goto('/app/index.html');
    await expectToday(page);

    await startSmartMix(page);
    await expect(page.getByLabel('Exit session')).toBeVisible({ timeout: 10_000 });

    const n = await grindStudySession(page, { maxCards: 6 });
    expect(n).toBeGreaterThan(0);

    // Healthy means the session is still interactive, reached Results, or is on
    // a discovery/finale curtain. The randomized Smart Mix pool owns full-session
    // behavior; this E2E keeps the browser contract bounded and stable.
    if (await isStudyResults(page)) {
      await expect(page.getByText(/cards right|first try|daily rank|right first try/i).first()).toBeVisible();
      await page.getByRole('button', { name: /^(Done|Back to Today)$/ }).click();
      await expectToday(page);
    } else {
      const inSession = await page.getByLabel('Exit session').isVisible().catch(() => false);
      const discovery = await page.locator('.mn-discover-shell, .mn-discover-curtain').first().isVisible().catch(() => false);
      expect(inSession || discovery).toBeTruthy();
    }
  });

  test('Smart Mix shows its intro before the study counter', async ({ page }) => {
    await seedStudiedGuest(page, { sessionLength: 8, studiedCount: 50, dueSkills: ['recall'] });
    await page.goto('/app/index.html');
    await expectToday(page);
    expect(await readDailyCardCount(page)).toBe(0);
    expect(await readPathDone(page)).not.toContain('smart-mix');

    await startSmartMix(page, { dismissIntro: false });
    await expect(page.locator('.mn-discover-curtain')).toBeVisible({ timeout: 8_000 });
    await expect(page.getByText(/Smart Mix/i).first()).toBeVisible();

    await dismissDrillIntroCurtain(page);
    await expect(page.getByLabel('Exit session')).toBeVisible({ timeout: 10_000 });
    await expectSessionCounter(page);
    expect(await readPathDone(page)).not.toContain('smart-mix');
  });

  test('focused Sentence listening from All drills counts toward daily cards', async ({ page }) => {
    await seedStudiedGuest(page, { sessionLength: 2, studiedCount: 50, dueSkills: ['listening'] });
    await page.goto('/app/index.html');
    await expectToday(page);

    await openAllDrills(page);
    const catalogue = page.getByRole('region', { name: 'Choose a drill' });
    await catalogue.getByRole('button', { name: 'Listening', exact: true }).click();
    const drill = catalogue.getByRole('button', { name: /Sentence listening|Spoken sentences/i }).first();
    await expect(drill).toBeVisible({ timeout: 8_000 });
    await expect(drill).toBeEnabled();
    const before = await readDailyCardCount(page);
    await drill.click();

    await dismissDrillIntroCurtain(page);
    await expect(page.getByLabel('Exit session')).toBeVisible({ timeout: 10_000 });
    let n = 0;
    for (let i = 0; i < 8; i += 1) {
      if (await readDailyCardCount(page) > before) break;
      const ok = await advanceStudyCard(page);
      if (!ok) break;
      n += 1;
    }
    expect(n).toBeGreaterThan(0);
    expect(await readDailyCardCount(page)).toBeGreaterThan(before);
  });

  test('All drills picker opens from More practice', async ({ page }) => {
    await openAllDrills(page);
  });
});
