// Tales list filters: every chip (level / length / topic) shares one compact height
// (≤36px), stays on one line, at phone widths, in English and Spanish; the topic
// dropdown and the list/cards toggle are visible without sideways scrolling.
// Default view = compact rows (≤96px, ≥5 visible at 390×844); cards stay available.
// Localhost + fresh isolated guest contexts only.
import { test, expect } from '@playwright/test';
import { readFileSync } from 'fs';
import { seedStudiedGuest, goTab } from './helpers.js';

const hsk1Tales = JSON.parse(readFileSync('src/stories.json', 'utf-8')).filter((x) => x.hsk === 1).map((x) => x.id);
const hsk1Words = Object.values(JSON.parse(readFileSync('src/hsk-vocabulary.json', 'utf-8')))
  .filter((w) => w && w.hsk === 1).map((w) => w.id);

for (const lang of ['en', 'spanish']) {
  for (const width of [360, 390]) {
    test(`Tales filter chips share one compact height @ ${width}px (${lang})`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await seedStudiedGuest(page, { studiedCount: 80 });
      await page.addInitScript(({ l, words, tales }) => {
        localStorage.setItem('hanzi_ui_language', l);
        try { // isolated context only: mark HSK 1 words studied and tales released
          const key = 'hanziSamurai_save_guest';
          const save = JSON.parse(localStorage.getItem(key));
          const base = save.srsMap[Object.keys(save.srsMap)[0]];
          for (const id of words) if (!save.srsMap[id]) save.srsMap[id] = base;
          localStorage.setItem(key, JSON.stringify(save));
          localStorage.setItem('hanziSamurai_save', JSON.stringify(save));
          localStorage.setItem('hanzi_tales_unlocked', JSON.stringify(tales));
        } catch { /* storage unavailable */ }
      }, { l: lang, words: hsk1Words, tales: hsk1Tales });
      await page.goto('/app/index.html');
      await goTab(page, lang === 'spanish' ? 'Práctica' : 'Tales');
      const chips = page.locator('.mn-tales-chip');
      await expect(chips.first()).toBeVisible({ timeout: 15_000 });
      const m = await page.evaluate(() => [...document.querySelectorAll('.mn-tales-chip')].map((el) => {
        const r = el.getBoundingClientRect();
        return { text: (el.tagName === 'SELECT' ? el.selectedOptions[0]?.textContent : el.textContent).trim(), h: r.height, lines: el.scrollHeight <= el.clientHeight + 1 };
      }));
      expect(m.length, 'level chips (4) + length and topic dropdowns (2)').toBeGreaterThanOrEqual(6);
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
      // Everything reachable without horizontal scrolling (topic dropdown + view toggle included).
      const off = await page.evaluate(() => [...document.querySelectorAll('.mn-tales-chip, [data-tales-view]')].map((el) => {
        const r = el.getBoundingClientRect();
        return { n: (el.getAttribute('aria-label') || el.textContent).trim(), l: r.left, r: r.right, w: window.innerWidth, vis: r.width > 0 };
      }).filter((c) => !c.vis || c.l < 0 || c.r > c.w + 0.5));
      expect(off, 'chips/toggle fully inside the viewport').toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
    });
  }
}

test.describe('Tales list vs cards view', () => {
  test.use({ viewport: { width: 390, height: 844 } });
  test('compact rows by default (≤96px, ≥5 visible); cards via toggle, remembered', async ({ page }) => {
    await seedStudiedGuest(page, { studiedCount: 80 });
    await page.addInitScript(({ words, tales }) => {
      try { // isolated context only
        const key = 'hanziSamurai_save_guest';
        const save = JSON.parse(localStorage.getItem(key));
        const base = save.srsMap[Object.keys(save.srsMap)[0]];
        for (const id of words) if (!save.srsMap[id]) save.srsMap[id] = base;
        localStorage.setItem(key, JSON.stringify(save));
        localStorage.setItem('hanziSamurai_save', JSON.stringify(save));
        localStorage.setItem('hanzi_tales_unlocked', JSON.stringify(tales));
      } catch { /* storage unavailable */ }
    }, { words: hsk1Words, tales: hsk1Tales });
    await page.goto('/app/index.html');
    await goTab(page, 'Tales');
    await expect(page.locator('[data-tale-row]').first()).toBeVisible({ timeout: 15_000 });
    await page.waitForTimeout(500);
    const rows = await page.evaluate(() => [...document.querySelectorAll('[data-tale-row]')].map((el) => {
      const r = el.getBoundingClientRect();
      return { h: r.height, top: r.top, bottom: r.bottom };
    }));
    for (const r of rows) expect(r.h, 'compact row height').toBeLessThanOrEqual(96);
    const visible = rows.filter((r) => r.top >= 0 && r.bottom <= 844).length;
    expect(visible, 'tales visible on one 390×844 screen').toBeGreaterThanOrEqual(5);

    await page.locator('[data-tales-view="cards"]').click();
    await expect(page.locator('[data-tale-row]')).toHaveCount(0);
    await expect(page.locator('[data-tale-index]').first()).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem('hanzi_tales_view'))).toBe('cards');
  });
});
