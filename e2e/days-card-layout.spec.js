// Progress → "Your days": on very wide screens the heatmap sits at the card's right
// edge instead of hugging the stats with an empty hole beside it. Phones/tablets unchanged.
// Localhost + isolated guest context only.
import { test, expect } from '@playwright/test';
import { seedStudiedGuest, expectToday, goTab } from './helpers.js';

const CASES = [
  { vp: { width: 390, height: 844 }, aligned: null, touch: true }, // phone: CSS untouched
  { vp: { width: 820, height: 1180 }, aligned: false, touch: true },
  { vp: { width: 1180, height: 820 }, aligned: false, touch: false },
  { vp: { width: 1440, height: 900 }, aligned: true, touch: false },
  { vp: { width: 1920, height: 1080 }, aligned: true, touch: false },
];

for (const c of CASES) {
  test.describe(`days card @ ${c.vp.width}x${c.vp.height}`, () => {
    test.use({ viewport: c.vp, hasTouch: c.touch, isMobile: c.touch && c.vp.width < 600, colorScheme: 'dark' });
    test('heatmap is right-aligned only on wide desktops and never overflows', async ({ page, baseURL }) => {
      expect(new URL(baseURL).hostname).toMatch(/^(localhost|127\.0\.0\.1)$/);
      await seedStudiedGuest(page, { sessionLength: 4 });
      await page.goto('/app/index.html');
      await expectToday(page);
      await goTab(page, 'Progress');
      await page.locator('.mn-days-heat').scrollIntoViewIfNeeded();
      const m = await page.evaluate(() => {
        const card = document.querySelector('.mn-days').getBoundingClientRect();
        const map = document.querySelector('.mn-days-map').getBoundingClientRect();
        const stats = document.querySelector('.mn-days-stats').getBoundingClientRect();
        return { cardR: card.right, mapR: map.right, mapL: map.left, statsR: stats.right,
          page: document.documentElement.scrollWidth, inner: window.innerWidth };
      });
      expect(m.mapR).toBeLessThanOrEqual(m.cardR);
      expect(m.page).toBeLessThanOrEqual(m.inner + 1);
      if (c.aligned) {
        expect(m.cardR - m.mapR).toBeLessThanOrEqual(24); // flush to the card padding
        expect(m.mapL).toBeGreaterThan(m.statsR);         // never overlaps the stats
      } else if (c.aligned === false) {
        expect(m.cardR - m.mapR).toBeGreaterThan(24);
      }
    });
  });
}
