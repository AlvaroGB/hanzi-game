// Gentle guest wall, with Firebase configured (see playwright.firebase-gate.config.js).
// Guest only: never signs in, all non-localhost traffic aborted, no data cleared
// beyond the isolated browser context's own fresh storage.
import { expect, test } from '@playwright/test';
import { dismissDrillIntroCurtain } from '../e2e/helpers.js';

const WALL_TEXT = 'Your progress is saved on this device.';

test.beforeEach(async ({ context }) => {
  await context.route('**/*', (route) => {
    const host = new URL(route.request().url()).hostname;
    return ['127.0.0.1', 'localhost'].includes(host) ? route.continue() : route.abort();
  });
});

const expectToday = (page) => expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible({ timeout: 20_000 });
const expectNoWall = (page) => expect(page.getByText(WALL_TEXT)).toHaveCount(0);
const srsCount = (page) => page.evaluate(() => {
  try { return Object.keys(JSON.parse(localStorage.getItem('hanziSamurai_save_guest') || '{}').srsMap || {}).length; } catch { return 0; }
});
const localDate = (offsetDays = 0) => {
  const d = new Date(); d.setDate(d.getDate() + offsetDays);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

async function firstRunToToday(page) {
  await page.goto('/app/');
  await page.getByRole('button', { name: /^Continue$/ }).click();
  await page.getByRole('button', { name: /^(Skip|Finish)$/ }).first().click();
  await expectToday(page);
}

async function startDrill(page) {
  await page.getByRole('button', {
    name: /Take today's path|Continue studying|Start today's session|Continue today's session|Start session|Smart Mix|Meet your first meanings|^Study\b/i,
  }).first().click();
  await dismissDrillIntroCurtain(page).catch(() => {});
  await expect(page.getByLabel('Exit session')).toBeVisible({ timeout: 15_000 });
}

async function expectGentleWall(page) {
  await expect(page.getByText(WALL_TEXT)).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText('Sign in to keep it safe across devices.')).toBeVisible();
  await expect(page.getByRole('button', { name: /Sign in with Google/ })).toBeVisible();
  const guest = page.getByRole('button', { name: 'Continue as guest' });
  await expect(guest).toBeVisible();
  await expect(guest).toBeInViewport({ ratio: 1 });
  const box = await guest.boundingBox();
  expect(box.width).toBeGreaterThanOrEqual(44);
  expect(box.height).toBeGreaterThanOrEqual(44);
  expect(box.y + box.height).toBeLessThanOrEqual(844);
  return guest;
}

test('teach card only, exit mid-drill, reload: straight to Today (no wall)', async ({ page }) => {
  await firstRunToToday(page);
  await startDrill(page);
  await expect.poll(() => srsCount(page)).toBeGreaterThan(0);
  await page.getByLabel('Exit session').click();
  await expectToday(page);
  for (let i = 0; i < 2; i++) {
    await page.goto('/app/');
    await expectToday(page);
    await expectNoWall(page);
  }
  await expect(page.getByTestId('home-google-signin')).toBeVisible();
});

test('finished session, reload: gentle wall; Continue as guest: Today; same-day reload: Today', async ({ page }) => {
  await firstRunToToday(page);
  await startDrill(page);
  // Walk the first-run sitting (teach cards + the Grow finale) to Results.
  const results = page.getByRole('button', { name: /^(Go to Today|Done|Back to Today)$/ });
  const steps = [/^Continue$/, /^Show the character$/, /^Show meaning$/, /^Show answer$/, /^Grow it$/];
  for (let i = 0; i < 80 && !(await results.first().isVisible().catch(() => false)); i++) {
    const curtain = page.locator('.mn-discover-curtain').first();
    if (await curtain.isVisible().catch(() => false)) {
      await curtain.click({ force: true }).catch(() => {});
      await page.waitForTimeout(650);
      continue;
    }
    // "Quick check" multiple-choice card (numbered options): any answer advances.
    const quick = page.getByRole('button', { name: /^1 \S/ }).first();
    if (await page.getByText(/Quick check/i).first().isVisible().catch(() => false)
      && await quick.click({ timeout: 2_000 }).then(() => true, () => false)) {
      await page.waitForTimeout(250);
      continue;
    }
    for (const name of steps) {
      const b = page.locator('.mn-stage button:visible').filter({ hasText: name }).first();
      if (await b.count() && await b.click({ timeout: 2_000 }).then(() => true, () => false)) break;
    }
    await page.waitForTimeout(250);
  }
  await expect(results.first(), 'first session should reach Results').toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('hanzi_guest_first_session_done'))).toBe('1');
  // In-session: Results -> Today never walls.
  await results.first().click();
  await expectToday(page);
  await expectNoWall(page);
  const before = await srsCount(page);
  expect(before).toBeGreaterThan(0);

  await page.goto('/app/');
  const guest = await expectGentleWall(page);
  await guest.click();
  await expectToday(page);
  expect(await srsCount(page)).toBe(before);
  expect(await page.evaluate(() => localStorage.getItem('hanzi_guest_gate_skipped'))).toBe(localDate(0));

  for (let i = 0; i < 2; i++) {
    await page.goto('/app/');
    await expectToday(page);
    await expectNoWall(page);
  }
  expect(await srsCount(page)).toBe(before);
});

test('skip from yesterday: wall shows again the next day; existing guest with gamesPlayed>0 is covered', async ({ page }) => {
  const yesterday = localDate(-1);
  await page.addInitScript((skippedOn) => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem('hanzi_onboarded', '1');
    localStorage.setItem('hanzi_overview_seen', '1');
    localStorage.setItem('hanzi_welcome_announced', '1');
    localStorage.setItem('hanzi_guest_gate_skipped', skippedOn);
    localStorage.setItem('hanziSamurai_save_guest', JSON.stringify({
      version: 7,
      srsMap: { 你: { introduced: true, lastSeen: Date.now() - 86_400_000 } },
      stats: { gamesPlayed: 2, timePlayed: 600 },
      hskLevels: [1],
      timestamp: Date.now(),
    }));
  }, yesterday);
  await page.goto('/app/');
  const guest = await expectGentleWall(page);
  await guest.click();
  await expectToday(page);
  await page.goto('/app/');
  await expectToday(page);
  await expectNoWall(page);
});
