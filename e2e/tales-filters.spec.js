// Tales list filters: every chip (level / length / topic) shares one compact height
// (≤36px), stays on one line, at phone widths, in English and Spanish.
// Localhost + fresh isolated guest contexts only.
import { test, expect } from '@playwright/test';
import { seedStudiedGuest, goTab } from './helpers.js';

for (const lang of ['en', 'spanish']) {
  for (const width of [360, 390]) {
    test(`Tales filter chips share one compact height @ ${width}px (${lang})`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await seedStudiedGuest(page, { studiedCount: 80 });
      await page.addInitScript((l) => localStorage.setItem('hanzi_ui_language', l), lang);
      await page.goto('/app/index.html');
      await goTab(page, 'Tales');
      const chips = page.locator('.mn-tales-chip');
      await expect(chips.first()).toBeVisible({ timeout: 15_000 });
      const m = await page.evaluate(() => [...document.querySelectorAll('.mn-tales-chip')].map((el) => {
        const r = el.getBoundingClientRect();
        return { text: (el.tagName === 'SELECT' ? el.selectedOptions[0]?.textContent : el.textContent).trim(), h: r.height, lines: el.scrollHeight <= el.clientHeight + 1 };
      }));
      expect(m.length, 'level (4) + length (4) + topic (1)').toBeGreaterThanOrEqual(9);
      for (const c of m) {
        expect(c.h, `"${c.text}" height`).toBeLessThanOrEqual(36);
        expect(c.lines, `"${c.text}" is one line`).toBe(true);
      }
      const hs = m.map((c) => c.h);
      expect(Math.max(...hs) - Math.min(...hs), 'all chips share one height').toBeLessThanOrEqual(1);
      // The filter block stays short: level row + length/topic row, both ≤ 2 × (32 + gap).
      const blockH = await page.evaluate(() => {
        const rows = [...document.querySelectorAll('[data-tales-filter-row]')];
        return rows.at(-1).getBoundingClientRect().bottom - rows[0].getBoundingClientRect().top;
      });
      expect(blockH, 'filter block height').toBeLessThanOrEqual(90);
    });
  }
}
