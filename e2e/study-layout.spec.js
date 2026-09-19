import { test, expect } from '@playwright/test';
import {
  seedStudiedGuest,
  expectToday,
  launchFocusedDrill,
  waitCardInteractive,
} from './helpers.js';

const VIEWPORTS = [
  { name: 'phone 390', width: 390, height: 844 },
  { name: 'desktop 1280', width: 1280, height: 800 },
];

const BASELINE_DRILLS = [
  { skill: 'Recall', label: 'Recall meaning', heading: /Recall/i, kind: 'reveal' },
  { skill: 'Listening', label: 'Word listening', heading: /Word listening/i, kind: 'mc' },
  { skill: 'Writing', label: 'Stroke order', heading: /Writing/i, kind: 'reveal' },
  { skill: 'Production', label: 'Say it out loud', heading: /Say it out loud/i, kind: 'reveal' },
  { skill: 'Reading', label: 'Read in context', heading: /Reading/i, kind: 'reveal' },
];

async function assertNoHorizontalOverflow(page) {
  const measures = await page.evaluate(() => {
    const card = document.querySelector('.mn-drill-slot .mn-card-lg')
      || document.querySelector('.mn-stage .mn-card-lg');
    const stage = document.querySelector('.mn-stage');
    const size = (el) => (el ? { scrollWidth: el.scrollWidth, clientWidth: el.clientWidth } : null);
    return {
      card: size(card),
      stage: size(stage),
      pageScrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    };
  });
  expect(measures.card, 'study card should be mounted').toBeTruthy();
  expect(measures.card.scrollWidth).toBeLessThanOrEqual(measures.card.clientWidth + 1);
  if (measures.stage) {
    expect(measures.stage.scrollWidth).toBeLessThanOrEqual(measures.stage.clientWidth + 1);
  }
  expect(measures.pageScrollWidth).toBeLessThanOrEqual(measures.innerWidth + 1);
}

async function isPainted(locator) {
  return locator.evaluate((el) => {
    const style = window.getComputedStyle(el);
    if (style.visibility === 'hidden' || style.display === 'none') return false;
    if (Number(style.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 8 && r.height > 8;
  }).catch(() => false);
}

async function assertTappable(locator) {
  await locator.scrollIntoViewIfNeeded();
  await expect(locator).toBeVisible();
  expect(await isPainted(locator), 'action is opacity-0 or collapsed').toBeTruthy();
  await expect(locator).toBeInViewport();
  await locator.click({ trial: true });
}

async function skipTeachCards(page, heading) {
  for (let i = 0; i < 8; i += 1) {
    if (await page.getByText(heading).first().isVisible().catch(() => false)) return;
    const teach = page.getByRole('button', { name: /Show the character|Show meaning/i }).first();
    if (!(await teach.isVisible().catch(() => false))) return;
    if (!(await isPainted(teach))) return;
    await teach.click();
    const cont = page.getByRole('button', { name: 'Continue' }).first();
    await expect(cont).toBeVisible({ timeout: 5_000 });
    await cont.click();
    await waitCardInteractive(page);
  }
}

async function assertNoInterceptingOverlay(page) {
  await expect(page.locator('.mn-discover-curtain').filter({ hasNot: page.locator('.is-leaving') })).toHaveCount(0);
  await expect(page.getByRole('dialog', { name: 'Choose a drill' })).toHaveCount(0);
}

test.describe('baseline drill layout', () => {
  for (const vp of VIEWPORTS) {
    for (const drill of BASELINE_DRILLS) {
      test(`${vp.name}: ${drill.label} does not clip or eat taps`, async ({ page }) => {
        await page.setViewportSize({ width: vp.width, height: vp.height });
        await seedStudiedGuest(page, { sessionLength: 4, studiedCount: 50 });
        await page.goto('/app/index.html');
        await expectToday(page);

        await launchFocusedDrill(page, { skill: drill.skill, label: drill.label });
        await skipTeachCards(page, drill.heading);
        await expect(page.getByText(drill.heading).first()).toBeVisible({ timeout: 10_000 });
        await assertNoInterceptingOverlay(page);
        await assertNoHorizontalOverflow(page);

        if (drill.kind === 'mc') {
          const option = page.locator('.mn-stage .mn-opt').first();
          await expect(option).toBeVisible({ timeout: 8_000 });
          await assertTappable(option);
          await option.click();
          await waitCardInteractive(page);
          const cont = page.getByRole('button', { name: 'Continue' }).first();
          await expect(cont).toBeVisible({ timeout: 8_000 });
          await assertTappable(cont);
        } else {
          const show = page.getByRole('button', { name: 'Show answer' }).first();
          const gotIt = page.getByRole('button', { name: /^(Got it|Good)$/ }).first();
          if (await isPainted(show)) {
            await assertTappable(show);
            await show.click();
          }
          await expect(gotIt).toBeVisible({ timeout: 8_000 });
          await assertTappable(gotIt);
        }

        await assertNoHorizontalOverflow(page);
        await assertNoInterceptingOverlay(page);
      });
    }
  }
});
