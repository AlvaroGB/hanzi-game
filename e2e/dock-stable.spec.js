// Phone dock stability (regression: Continue "bounced" up to mid-screen after answering, and a
// fade-to-black gradient sat over the card). For every docked drill, in REAL phone conditions
// (touch + isMobile emulation, dark theme, tall 412px Android-style viewport):
//   - the dock's box is identical (top/height ±2px) before and after answering, and stays put
//     through the whole answer animation window (sampled every 100ms — no bounce);
//   - its top equals viewport bottom − its height (pinned, safe-area 0);
//   - no visible card text intersects it (scrolled to the end, worst case);
//   - no gradient overlay (fixed/sticky, or the dock itself / its pseudos) sits over the stage.
// Why e2e/docked-actions.spec.js missed it: it only measured AFTER the reveal (never compared to
// before), sampled once after a 700ms wait (the bounce is the animation), ran desktop Chromium
// without touch for most drills, had no Sentence builder / teach card, and never looked for a gradient.
// Localhost + isolated guest contexts only.
import { test, expect } from '@playwright/test';
import { seedStudiedGuest, launchFocusedDrill, expectToday } from './helpers.js';
import { HEADER_DRILLS } from './drillHeaderDrills.js';

const VIEWPORTS = [{ width: 390, height: 844 }, { width: 412, height: 915 }];
const DRILLS = [
  { id: 'sentence-builder', how: 'tiles' },
  { id: 'recall', how: 'show' },
  { id: 'in-context', how: 'pick' },
  { id: 'sentence-shadow', how: 'show' },
  { id: 'writing', how: 'showme' },
  { id: 'char-discover', how: 'teach' }, // Study teach card: Show meaning → Continue
];

const dockBox = (page) => page.evaluate(() => {
  const r = document.querySelector('.mn-stage-foot').getBoundingClientRect();
  return { top: r.top, height: r.height, bottom: r.bottom, vh: window.innerHeight };
});

async function answer(page, how) {
  const foot = page.locator('.mn-stage-foot');
  if (how === 'pick') await page.locator('.mn-stage .mn-opt').first().click({ timeout: 8000 });
  else if (how === 'show') await page.getByRole('button', { name: 'Show answer' }).click({ timeout: 8000 });
  else if (how === 'showme') await page.getByRole('button', { name: /show me/i }).click({ timeout: 8000 });
  else if (how === 'teach') {
    for (let i = 0; i < 3; i++) {
      const b = foot.getByRole('button', { name: /Show the character|Show meaning/ });
      if (!(await b.first().isVisible().catch(() => false))) break;
      await b.first().click();
      await page.waitForTimeout(200);
    }
  } else {
    for (let i = 0; i < 12; i++) {
      if (await foot.getByRole('button', { name: 'Continue' }).isVisible().catch(() => false)) break;
      const tile = page.locator('.mn-drill-panel-body button:not([disabled]):not([aria-label^="Slot"])').first(); // rack tiles only (a filled slot pops back)
      const r = await tile.boundingBox().catch(() => null);
      if (!r) break;
      await page.touchscreen.tap(r.x + r.width / 2, r.y + r.height / 2);
      await page.waitForTimeout(250);
    }
  }
}

for (const vp of VIEWPORTS) {
  for (const d of DRILLS) {
    test.describe(`dock stable @ ${vp.width}x${vp.height} — ${d.id}`, () => {
      test.use({ viewport: vp, hasTouch: true, isMobile: true, colorScheme: 'dark' });
      test('dock does not move, cover text, or fade the card', async ({ page, baseURL }, testInfo) => {
        expect(new URL(baseURL).hostname).toMatch(/^(localhost|127\.0\.0\.1)$/);
        await seedStudiedGuest(page, { sessionLength: 4, studiedCount: 80 });
        await page.addInitScript(() => localStorage.setItem('hanzi_words_studied', '2000'));
        await page.goto('/app/index.html');
        await expectToday(page);
        await launchFocusedDrill(page, HEADER_DRILLS.find((x) => x.id === d.id));
        await page.waitForTimeout(500);

        const before = await dockBox(page);
        await answer(page, d.how);
        const samples = [];
        for (let i = 0; i < 9; i++) { samples.push(await dockBox(page)); await page.waitForTimeout(100); }
        await page.waitForTimeout(500);
        const after = await dockBox(page);
        if (process.env.SHOT_DIR && vp.width === 390 && ['sentence-builder', 'recall'].includes(d.id)) {
          await page.screenshot({ path: `${process.env.SHOT_DIR}/${process.env.SHOT_PHASE}-${d.id}-390-dark.png` });
        }
        // The answered state must really be reached (a Continue or the rating bar is in the dock).
        await expect(page.locator('.mn-stage-foot').getByRole('button', { name: /Continue|Got it/ }).first()).toBeVisible();

        for (const s of [...samples, after]) {
          expect(Math.abs(s.top - before.top), `${d.id}: dock top ${s.top} vs before ${before.top}`).toBeLessThanOrEqual(2);
          expect(Math.abs(s.height - before.height), `${d.id}: dock height ${s.height} vs before ${before.height}`).toBeLessThanOrEqual(2);
        }
        expect(Math.abs(after.top - (after.vh - after.height)), `${d.id}: dock pinned to viewport bottom`).toBeLessThanOrEqual(2);

        const m = await page.evaluate(() => {
          const foot = document.querySelector('.mn-stage-foot');
          const fr = foot.getBoundingClientRect();
          // worst case: every scroller at its end
          for (const el of document.querySelectorAll('.mn-scroll, .mn-stage')) el.scrollTop = el.scrollHeight;
          const hits = [];
          const walker = document.createTreeWalker(document.querySelector('.mn-stage'), NodeFilter.SHOW_TEXT);
          for (let n = walker.nextNode(); n; n = walker.nextNode()) {
            if (!n.textContent.trim() || foot.contains(n)) continue;
            const pe = n.parentElement; const cs = getComputedStyle(pe);
            if (cs.visibility === 'hidden' || cs.display === 'none' || Number(cs.opacity) === 0) continue;
            const rg = document.createRange(); rg.selectNodeContents(n);
            for (const r of rg.getClientRects()) {
              if (r.width < 1 || r.height < 1) continue;
              if (r.bottom > fr.top + 1 && r.top < fr.bottom - 1 && r.right > fr.left && r.left < fr.right) hits.push(n.textContent.trim().slice(0, 40));
            }
          }
          const gradients = [];
          for (const el of document.querySelectorAll('body *')) {
            for (const pseudo of [null, '::before', '::after']) {
              const cs = getComputedStyle(el, pseudo);
              if (!String(cs.backgroundImage).includes('gradient')) continue;
              if (pseudo && cs.content === 'none') continue;
              const r = el.getBoundingClientRect();
              const overlays = cs.position === 'fixed' || cs.position === 'sticky' || foot.contains(el) || el === foot;
              if (overlays && r.bottom > window.innerHeight - 200 && r.height > 0) gradients.push(`${el.className}${pseudo || ''}`);
            }
          }
          return { hits, gradients, footBg: getComputedStyle(foot).backgroundImage, footColor: getComputedStyle(foot).backgroundColor };
        });
        expect(m.hits, `${d.id}: visible card text under the dock`).toEqual([]);
        expect(m.gradients, `${d.id}: gradient overlay at the bottom`).toEqual([]);
        expect(m.footBg, 'no gradient/image on the dock').toBe('none');
        expect(m.footColor, 'dock background is solid and opaque').toMatch(/^rgb\(/);
      });
    });
  }
}
