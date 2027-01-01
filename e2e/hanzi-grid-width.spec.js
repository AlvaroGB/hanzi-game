// Pick character's 2x2 hanzi grid fills the card's content width on phones (two equal
// columns, ~12px gap). It used to shrink-wrap to ~75px tiles centred in a wide card.
// Localhost + isolated guest context only.
import { test, expect } from '@playwright/test';
import { seedStudiedGuest, launchFocusedDrill, expectToday } from './helpers.js';
import { HEADER_DRILLS } from './drillHeaderDrills.js';

for (const vp of [{ width: 390, height: 844 }]) {
  test.describe(`hanzi option grid @ ${vp.width}x${vp.height}`, () => {
    test.use({ viewport: vp, hasTouch: true, isMobile: true, colorScheme: 'dark' });
    test('pick-character grid spans the card content width', async ({ page, baseURL }) => {
      expect(new URL(baseURL).hostname).toMatch(/^(localhost|127\.0\.0\.1)$/);
      await seedStudiedGuest(page, { sessionLength: 4, studiedCount: 80 });
      await page.addInitScript(() => localStorage.setItem('hanzi_words_studied', '2000'));
      await page.goto('/app/index.html');
      await expectToday(page);
      await launchFocusedDrill(page, HEADER_DRILLS.find((x) => x.id === 'pick-character'));
      await page.waitForTimeout(500);
      if (process.env.SHOT_PATH) await page.screenshot({ path: process.env.SHOT_PATH });
      const m = await page.evaluate(() => {
        const tiles = [...document.querySelectorAll('.mn-stage .mn-opt[data-n]')];
        const grid = tiles[0].parentElement;
        const card = grid.closest('.mn-card-lg');
        const cs = getComputedStyle(card);
        const cr = card.getBoundingClientRect();
        const inner = cr.width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - parseFloat(cs.borderLeftWidth) - parseFloat(cs.borderRightWidth);
        const rects = tiles.map((t) => t.getBoundingClientRect());
        return { n: tiles.length, gridW: grid.getBoundingClientRect().width, inner, widths: rects.map((r) => r.width), heights: rects.map((r) => r.height),
          left: Math.min(...rects.map((r) => r.left)), right: Math.max(...rects.map((r) => r.right)), cardL: cr.left, cardR: cr.right,
          gap: rects[1] ? rects[1].left - rects[0].right : 0 };
      });
      expect(m.n, '2x2 grid').toBe(4);
      expect(m.gridW / m.inner, `grid ${m.gridW}px of ${m.inner}px card content`).toBeGreaterThanOrEqual(0.85);
      expect((m.right - m.left) / m.inner, 'tiles span the content width').toBeGreaterThanOrEqual(0.85);
      expect(m.left).toBeGreaterThanOrEqual(m.cardL - 1);
      expect(m.right).toBeLessThanOrEqual(m.cardR + 1);
      expect(Math.abs(m.widths[0] - m.widths[1]), 'equal columns').toBeLessThanOrEqual(1);
      expect(Math.abs(m.gap - 12), `gap ${m.gap}`).toBeLessThanOrEqual(2);
      for (const h of m.heights) expect(h).toBeGreaterThanOrEqual(70);
    });
  });
}
