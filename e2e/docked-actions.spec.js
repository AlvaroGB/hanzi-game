// Pinned action dock (phones): every drill's rating bar / Continue sits in the same
// viewport-bottom position, with its heading question, never covering card content.
// Also: no redundant "Play original again" (Sentence shadow's big speaker replays).
// Localhost + fresh isolated guest contexts only (no sign-in, no learner data).
import { test, expect } from '@playwright/test';
import { seedStudiedGuest, launchFocusedDrill, expectToday } from './helpers.js';
import { HEADER_DRILLS } from './drillHeaderDrills.js';

const VIEWPORTS = [{ width: 360, height: 800 }, { width: 390, height: 844 }];
// rating: self-graded (Show answer → Missed/Tough/Got it/Easy). continue: picks an option, then Continue.
const DRILLS = [
  { id: 'recall', kind: 'rating' },
  { id: 'say-it', kind: 'rating' },
  { id: 'sentence-shadow', kind: 'rating' },
  { id: 'writing', kind: 'rating', touch: true }, // phone quiz path → "Show me" → shared rating bar
  { id: 'listening', kind: 'continue' },
  { id: 'in-context', kind: 'continue' },
  { id: 'listen-choice', kind: 'continue' },
];
// Dock bottom padding is 12px + safe-area inset (0 in emulation): every drill must land on it.
const DOCK_GAP = 12;

async function seed(page) {
  await seedStudiedGuest(page, { sessionLength: 4, studiedCount: 80 });
  await page.addInitScript(() => localStorage.setItem('hanzi_words_studied', '2000'));
}

async function reachDock(page, d) {
  const dock = page.locator('.mn-stage-foot');
  if (d.kind === 'continue') {
    await page.locator('.mn-stage .mn-opt').first().click({ timeout: 8000 });
    await expect(dock.getByRole('button', { name: 'Continue' })).toBeVisible({ timeout: 6000 });
  } else if (d.id === 'writing') {
    await page.getByRole('button', { name: /show me/i }).click({ timeout: 8000 });
    await expect(dock.locator('[data-rating-bar]')).toBeVisible({ timeout: 6000 });
  } else {
    await page.getByRole('button', { name: 'Show answer' }).click({ timeout: 8000 });
    await expect(dock.locator('[data-rating-bar]')).toBeVisible({ timeout: 6000 });
  }
  await page.waitForTimeout(700); // reveal animation
}

for (const vp of VIEWPORTS) {
  test.describe(`pinned action dock @ ${vp.width}x${vp.height}`, () => {
    for (const d of DRILLS) {
      test.describe(d.id, () => {
        test.use({ viewport: vp, ...(d.touch ? { hasTouch: true, isMobile: true } : {}) });
        test(`${d.id}: actions anchored at the bottom, heading present, nothing covered`, async ({ page, baseURL }, testInfo) => {
          expect(new URL(baseURL).hostname).toMatch(/^(localhost|127\.0\.0\.1)$/);
          const meta = HEADER_DRILLS.find((x) => x.id === d.id);
          await seed(page);
          await page.goto('/app/index.html');
          await expectToday(page);
          await launchFocusedDrill(page, meta);
          await reachDock(page, d);

          const m = await page.evaluate(() => {
            const foot = document.querySelector('.mn-stage-foot');
            const btns = [...foot.querySelectorAll('button')].filter((b) => b.getBoundingClientRect().height > 0);
            const fr = foot.getBoundingClientRect();
            const lowest = Math.max(...btns.map((b) => b.getBoundingClientRect().bottom));
            const scroller = document.querySelector('.mn-scroll');
            if (scroller) scroller.scrollTop = scroller.scrollHeight; // worst case: scrolled to the end
            const card = document.querySelector('.mn-stage .mn-card-lg');
            const cr = card.getBoundingClientRect();
            const q = foot.querySelector('[data-rating-question]');
            const body = document.querySelector('.mn-drill-panel-body');
            const bodyStyle = body ? getComputedStyle(body) : null;
            const bodyWidth = body ? body.getBoundingClientRect().width - parseFloat(bodyStyle.paddingLeft) - parseFloat(bodyStyle.paddingRight) : 0;
            const optionFill = [...document.querySelectorAll('.mn-drill-panel-body .mn-opt[data-n]')].map((o) => o.getBoundingClientRect().width / bodyWidth);
            return {
              optionFill,
              gap: Math.round((window.innerHeight - lowest) * 10) / 10,
              footTop: fr.top, cardBottom: cr.bottom,
              position: getComputedStyle(foot).position,
              question: q ? q.textContent.trim() : null,
              ratingBtns: foot.querySelectorAll('[data-rate]').length,
              hasOriginalAgain: /play original again/i.test(document.body.textContent),
            };
          });
          await page.screenshot({ path: testInfo.outputPath(`${d.id}-${vp.width}.png`) });
          expect(m.position, 'dock is pinned').toBe('fixed');
          if (d.id === 'listen-choice' || d.id === 'in-context') {
            expect(m.optionFill.length).toBeGreaterThan(0);
            for (const fill of m.optionFill) expect(fill, d.id + ': answered options fill the card width').toBeGreaterThanOrEqual(0.88);
          }
          expect(m.hasOriginalAgain).toBe(false);
          expect(m.cardBottom, `${d.id}: dock must not cover the card`).toBeLessThanOrEqual(m.footTop + 1);
          expect(Math.abs(m.gap - DOCK_GAP), `${d.id}: lowest dock button is at the shared bottom position (gap ${m.gap})`).toBeLessThanOrEqual(2);
          if (d.kind === 'rating') {
            expect(m.ratingBtns).toBe(4);
            expect(m.question, `${d.id}: rating bar has its heading question`).toMatch(/\?$/);
          }
        });
      });
    }
  });
}
