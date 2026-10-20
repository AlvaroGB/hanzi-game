import { test, expect } from '@playwright/test';
import {
  seedStudiedGuest,
  expectToday,
  startSmartMix,
  launchFocusedDrill,
  dismissDrillIntroCurtain,
  advanceStudyCard,
  isStudyResults,
  waitCardInteractive,
} from './helpers.js';

test.use({ viewport: { width: 390, height: 844 } });

/**
 * Collapse back-to-back reads of the same card. A transition can expose the
 * outgoing card twice; that is not a pool repeat.
 */
function collapseAdjacent(ids) {
  const out = [];
  for (const id of ids) {
    if (out.length === 0 || out[out.length - 1] !== id) out.push(id);
  }
  return out;
}

test('Endless rotates through the live pool instead of looping on ~10 items', async ({ page }) => {
  test.setTimeout(240_000);

  await seedStudiedGuest(page, { sessionLength: 8, studiedCount: 50, dueSkills: ['recall'] });
  await page.goto('/app/index.html');
  await expectToday(page);

  await startSmartMix(page, { dismissIntro: false });
  await expect(page.locator('.mn-discover-curtain')).toBeVisible({ timeout: 8_000 });

  const endlessToggle = page.locator('button.mn-discover-endless');
  await expect(endlessToggle).toBeVisible();
  await expect(endlessToggle).toHaveText('Enable Endless Mode');
  await endlessToggle.click();
  await expect(endlessToggle).toHaveAttribute('aria-pressed', 'true');

  await dismissDrillIntroCurtain(page);
  await expect(page.getByLabel('Exit session')).toBeVisible({ timeout: 10_000 });
  await waitCardInteractive(page);

  const ids = [];
  let turns = 0;
  for (let i = 0; i < 22; i += 1) {
    await waitCardInteractive(page);
    const stage = page.locator('.mn-stage').first();
    const id = await stage.getAttribute('data-word-id');
    if (id) ids.push(id);
    // Self-graded choices (Pick character, tone match, …) are `.mn-opt` tiles.
    // advanceStudyCard only sees `.mn-row-tap` / `.mn-pressable`, so an
    // unanswered tile makes it hit Send feedback and report success without
    // leaving the card. Choose one first; Continue is the control it presses.
    const choice = stage.locator('button.mn-opt:not([disabled])').first();
    if (await choice.isVisible().catch(() => false)) {
      await choice.click();
      await page.getByRole('button', { name: 'Continue' }).waitFor({ state: 'visible', timeout: 5_000 });
    }
    const advanced = await advanceStudyCard(page);
    if (!advanced || await isStudyResults(page)) break;
    turns += 1;
  }

  expect(await isStudyResults(page)).toBe(false);
  expect(turns, `stopped after ${turns} advances; ids=${ids.join(',')}`).toBeGreaterThanOrEqual(16);
  expect(new Set(ids).size, `ids=${ids.join(',')}`).toBeGreaterThan(10);

  const distinct = collapseAdjacent(ids);
  for (let i = 0; i + 4 <= distinct.length; i += 1) {
    const windowIds = distinct.slice(i, i + 4);
    expect(new Set(windowIds).size, `id repeated inside [${windowIds.join(', ')}]`).toBe(windowIds.length);
  }
});

test('Recall word Endless rotates through the learned pool (aimed drill, live top-ups)', async ({ page }) => {
  test.setTimeout(240_000);

  // seedStudiedGuest clamps studiedCount to STUDIED_HSK1_IDS (80). Recall word
  // unlocks at 8 studied items (drills.js unlockAt / drillFocusAt).
  await seedStudiedGuest(page, { sessionLength: 8, studiedCount: 80, dueSkills: ['recall'] });
  await page.goto('/app/index.html');
  await expectToday(page);

  await launchFocusedDrill(page, { skill: 'Recall', label: 'Recall word', dismissIntro: false });
  await expect(page.locator('.mn-discover-curtain')).toBeVisible({ timeout: 8_000 });

  const endlessToggle = page.locator('button.mn-discover-endless');
  await expect(endlessToggle).toBeVisible();
  await expect(endlessToggle).toHaveText('Enable Endless Mode');
  await endlessToggle.click();
  await expect(endlessToggle).toHaveAttribute('aria-pressed', 'true');

  await dismissDrillIntroCurtain(page);
  await expect(page.getByLabel('Exit session')).toBeVisible({ timeout: 10_000 });
  await waitCardInteractive(page);

  const ids = [];
  let turns = 0;
  for (let i = 0; i < 22; i += 1) {
    await waitCardInteractive(page);
    const stage = page.locator('.mn-stage').first();
    const id = await stage.getAttribute('data-word-id');
    if (id) ids.push(id);
    // Self-graded choices (Pick character, tone match, …) are `.mn-opt` tiles.
    // advanceStudyCard only sees `.mn-row-tap` / `.mn-pressable`, so an
    // unanswered tile makes it hit Send feedback and report success without
    // leaving the card. Choose one first; Continue is the control it presses.
    const choice = stage.locator('button.mn-opt:not([disabled])').first();
    if (await choice.isVisible().catch(() => false)) {
      await choice.click();
      await page.getByRole('button', { name: 'Continue' }).waitFor({ state: 'visible', timeout: 5_000 });
    }
    const advanced = await advanceStudyCard(page);
    if (!advanced || await isStudyResults(page)) break;
    turns += 1;
  }

  expect(await isStudyResults(page)).toBe(false);
  expect(turns, `stopped after ${turns} advances; ids=${ids.join(',')}`).toBeGreaterThanOrEqual(16);
  expect(new Set(ids).size, `ids=${ids.join(',')}`).toBeGreaterThan(10);
});
