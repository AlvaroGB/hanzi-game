import { test, expect } from '@playwright/test';
import { readFileSync } from 'fs';
import { seedStudiedGuest, goTab } from './helpers.js';

const hsk1Tales = JSON.parse(readFileSync('src/stories.json', 'utf-8')).filter((s) => s.hsk === 1).map((s) => s.id);
const hsk1Words = Object.values(JSON.parse(readFileSync('src/hsk-vocabulary.json', 'utf-8')))
  .filter((w) => w && w.hsk === 1).map((w) => w.id);

// A story must open at the top even when the Tales list was scrolled down — the
// list and the Reader share one `.mn-scroll` container.
const VIEWPORTS = [
  { name: 'mobile', width: 390, height: 844 },
  { name: 'tablet', width: 820, height: 1180 },
  { name: 'desktop', width: 1440, height: 900 },
];

for (const vp of VIEWPORTS) {
  test(`Tales opens a story at the top and restores the list on back (${vp.name})`, async ({ page }) => {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await seedStudiedGuest(page, { studiedCount: 80 });
    // Isolated Playwright context only: mark every HSK 1 word studied and every HSK 1 tale released.
    await page.addInitScript(({ words, tales }) => {
      try {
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
    const cards = page.locator('[data-tale-index]');
    await expect(cards.first()).toBeVisible({ timeout: 15_000 });

    const scroller = page.locator('.mn-scroll').first();
    const scrollTop = () => scroller.evaluate((el) => el.scrollTop);
    const maxScroll = await scroller.evaluate((el) => el.scrollHeight - el.clientHeight);
    test.skip(maxScroll < 80, 'tales list does not overflow at this viewport');

    const target = Math.min(maxScroll, 400);
    await scroller.evaluate((el, y) => { el.scrollTop = y; }, target);
    await expect.poll(scrollTop).toBeGreaterThan(40);
    // Open a card that is on screen at the current offset (a real tap would not
    // scroll first), and record the offset it was opened from.
    const listY = await scroller.evaluate((el) => {
      const box = el.getBoundingClientRect();
      const card = [...document.querySelectorAll('[data-tale-index]:not([disabled])')].find((c) => {
        const r = c.getBoundingClientRect();
        return r.top >= box.top + 20 && r.bottom <= box.bottom - 20;
      });
      if (!card) throw new Error('no openable tale card on screen');
      const y = el.scrollTop;
      card.click();
      return y;
    });
    await expect(page.getByText('‹ All tales')).toBeVisible();
    await expect.poll(scrollTop).toBe(0);
    await expect(page.getByText('‹ All tales')).toBeInViewport();

    await page.getByText('‹ All tales').click();
    await expect(cards.first()).toBeVisible();
    await expect.poll(async () => Math.abs((await scrollTop()) - listY)).toBeLessThan(4);
  });
}
