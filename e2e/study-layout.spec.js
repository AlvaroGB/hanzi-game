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

// Viewport fit: a revealed card, its rating question and all four rating
// buttons sit inside the viewport WITHOUT scrolling (tokens.css "Drill card
// fits the viewport"). Measured from element rects at scroll 0 — the desktop
// stage clips overflow, so scrollHeight would report a spilled card as fine.
// The full sweep across modes and sizes is scripts/layout-fit.
const FIT_VIEWPORTS = [
  { name: 'laptop 1366x768', width: 1366, height: 768 },
  { name: 'phone 375x667', width: 375, height: 667 },
];
const FIT_DRILLS = [
  { skill: 'Recall', label: 'Recall meaning', heading: /Recall/i },
  { skill: 'Recall', label: 'Recall word', heading: /Recall/i },
];

async function lowestSpill(page) {
  return page.evaluate(() => {
    window.scrollTo(0, 0);
    const stage = document.querySelector('.mn-stage');
    for (const n of [stage, document.querySelector('.mn-scroll')]) if (n) n.scrollTop = 0;
    const H = window.innerHeight;
    const bottom = (sel) => Math.max(...[...document.querySelectorAll(sel)]
      .map((el) => el.getBoundingClientRect())
      .filter((r) => r.width > 0 && r.height > 0)
      .map((r) => r.bottom), -Infinity);
    return {
      card: bottom('.mn-stage .mn-drill-slot > .mn-card-lg') - H,
      rate: bottom('.mn-stage .mn-rate-btn') - H,
    };
  });
}

test.describe('revealed drill card fits the viewport', () => {
  for (const vp of FIT_VIEWPORTS) {
    for (const drill of FIT_DRILLS) {
      test(`${vp.name}: ${drill.label} reveal needs no scroll`, async ({ page }) => {
        await page.setViewportSize({ width: vp.width, height: vp.height });
        await seedStudiedGuest(page, { sessionLength: 4, studiedCount: 50 });
        await page.goto('/app/index.html');
        await expectToday(page);
        await launchFocusedDrill(page, { skill: drill.skill, label: drill.label });
        await skipTeachCards(page, drill.heading);
        const show = page.getByRole('button', { name: 'Show answer' }).first();
        await expect(show).toBeVisible({ timeout: 10_000 });
        await show.click();
        await expect(page.getByRole('button', { name: /^(Got it|Good)$/ }).first()).toBeVisible({ timeout: 8_000 });
        await page.waitForTimeout(600); // reveal expand settles
        const spill = await lowestSpill(page);
        expect(spill.rate, 'rating buttons below the fold').toBeLessThanOrEqual(1);
        expect(spill.card, 'revealed card below the fold').toBeLessThanOrEqual(1);
      });
    }
  }
});

test.describe('tablet portrait study card', () => {
  test('tablet 820: card and footer CTA share the same width', async ({ page }) => {
    await page.setViewportSize({ width: 820, height: 1180 });
    await seedStudiedGuest(page, { sessionLength: 4, studiedCount: 50 });
    await page.goto('/app/index.html');
    await expectToday(page);
    await launchFocusedDrill(page, { skill: 'Recall', label: 'Recall meaning' });
    await expect(page.locator('.mn-drill-slot > .mn-card-lg')).toBeVisible({ timeout: 10_000 });
    const edges = await page.evaluate(() => {
      const card = document.querySelector('.mn-drill-slot > .mn-card-lg').getBoundingClientRect();
      const cta = document.querySelector('.mn-stage-foot .mn-cta, .mn-stage-foot button');
      if (!cta) return null;
      const r = cta.getBoundingClientRect();
      return { cardW: card.width, ctaW: r.width, dLeft: Math.abs(card.left - r.left) };
    });
    test.skip(!edges, 'no footer action on this card front');
    // CTA sits inside the card's edges (8px footer gutter), never wider than it.
    expect(edges.ctaW).toBeLessThanOrEqual(edges.cardW + 1);
    expect(edges.dLeft).toBeLessThanOrEqual(12);
  });
});

test.describe('desktop Study card width', () => {
  test('1920px: a content-light New word card fills its column, not a 280px sliver', async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.addInitScript(() => {
      try {
        localStorage.clear();
        localStorage.setItem('hanzi_onboarded', '1');
        localStorage.setItem('hanzi_session_length', '8');
      } catch {}
    });
    await page.goto('/app/index.html');
    await page.getByRole('button', { name: /Take today/i }).click();
    await expect(page.getByText('Smart Mix').first()).toBeVisible({ timeout: 10_000 });
    await page.waitForTimeout(1500); // curtain keys arm after the intro settles
    await page.keyboard.press('Space'); // dismiss intro curtain
    const card = page.locator('.mn-drill-slot > .mn-card-lg').first();
    await expect(card).toBeVisible({ timeout: 10_000 });
    await page.waitForTimeout(1200);
    const w = (await card.boundingBox()).width;
    expect(w).toBeGreaterThanOrEqual(480);
    expect(w).toBeLessThanOrEqual(600);
  });
});
