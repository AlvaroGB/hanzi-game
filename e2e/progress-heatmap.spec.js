// Progress → "Your days": the 12-week heatmap scales up on desktop (it used to stay
// at 13px phone squares inside a ~1200px card) and is unchanged on phones.
// Localhost + isolated guest context only.
import { test, expect } from '@playwright/test';
import { seedStudiedGuest, expectToday, goTab } from './helpers.js';

const CASES = [
  { vp: { width: 390, height: 844 }, min: 12, max: 14, touch: true },
  { vp: { width: 820, height: 1180 }, min: 12, max: 14, touch: true },
  { vp: { width: 1180, height: 820 }, min: 22, max: 40, touch: false },
  { vp: { width: 1440, height: 900 }, min: 22, max: 40, touch: false },
  { vp: { width: 1920, height: 1080 }, min: 22, max: 40, touch: false },
];

for (const c of CASES) {
  test.describe(`progress heatmap @ ${c.vp.width}x${c.vp.height}`, () => {
    test.use({ viewport: c.vp, hasTouch: c.touch, isMobile: c.touch && c.vp.width < 600, colorScheme: 'dark' });
    test('heat squares are sized for the screen and stay inside the card', async ({ page, baseURL }) => {
      expect(new URL(baseURL).hostname).toMatch(/^(localhost|127\.0\.0\.1)$/);
      await seedStudiedGuest(page, { sessionLength: 4 });
      await page.goto('/app/index.html');
      await expectToday(page);
      await goTab(page, 'Progress');
      const heat = page.locator('.mn-days-heat');
      await heat.scrollIntoViewIfNeeded();
      const m = await page.evaluate(() => {
        const cell = document.querySelector('.mn-days-heat .mn-heat-cell').getBoundingClientRect();
        const card = document.querySelector('.mn-days').getBoundingClientRect();
        const grid = document.querySelector('.mn-days-heat').getBoundingClientRect();
        return { cell: cell.width, cellH: cell.height, gridR: grid.right, cardR: card.right,
          page: document.documentElement.scrollWidth, inner: window.innerWidth };
      });
      expect(m.cell).toBeGreaterThanOrEqual(c.min);
      expect(m.cell).toBeLessThanOrEqual(c.max);
      expect(Math.abs(m.cell - m.cellH)).toBeLessThanOrEqual(1);
      expect(m.gridR).toBeLessThanOrEqual(m.cardR);
      expect(m.page).toBeLessThanOrEqual(m.inner + 1);
    });
  });
}
