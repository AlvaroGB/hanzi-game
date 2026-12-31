/* global process */
import { test, expect } from '@playwright/test';
import { readFileSync } from 'fs';
import { seedStudiedGuest, goTab } from './helpers.js';

const hsk1Tales = JSON.parse(readFileSync('src/stories.json', 'utf-8')).filter((s) => s.hsk === 1).map((s) => s.id);
const hsk1Words = Object.values(JSON.parse(readFileSync('src/hsk-vocabulary.json', 'utf-8')))
  .filter((w) => w && w.hsk === 1).map((w) => w.id);

// Phone-width Tales reader header: every pill/chip/toggle must be one line,
// must not overflow its own box, and must not overlap a sibling.
for (const width of [360, 390]) {
  test(`Tales reader header pills stay single-line and disjoint at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await seedStudiedGuest(page, { studiedCount: 80 });
    // Isolated Playwright context only: mark HSK 1 words studied and tales released.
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
    const cards = page.locator('[data-tale-index]:not([disabled])');
    await expect(cards.first()).toBeVisible({ timeout: 15_000 });
    const count = Math.min(await cards.count(), 4);

    for (let i = 0; i < count; i++) {
      await cards.nth(i).scrollIntoViewIfNeeded();
      await cards.nth(i).click();
      const header = page.locator('[data-tale-header]');
      await expect(header).toBeVisible();

      const measure = () => page.evaluate(() => {
        const rect = (el) => el.getBoundingClientRect();
        const inner = (el) => {
          const r = rect(el); const cs = getComputedStyle(el);
          return {
            left: r.left + parseFloat(cs.paddingLeft), right: r.right - parseFloat(cs.paddingRight),
            top: r.top, bottom: r.bottom,
          };
        };
        const out = [];
        for (const [group, sel] of [['header', '[data-tale-header]'], ['controls', '[data-tale-controls]']]) {
          const root = document.querySelector(sel);
          const bounds = inner(root);
          for (const el of root.querySelectorAll('.mn-pill')) {
            const r = rect(el); const cs = getComputedStyle(el);
            out.push({
              group, text: el.textContent.trim(), bounds,
              left: r.left, right: r.right, top: r.top, bottom: r.bottom, height: r.height,
              lineHeight: parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.3,
              overflowX: el.scrollWidth - el.clientWidth, overflowY: el.scrollHeight - el.clientHeight,
            });
          }
        }
        return { pills: out, docOverflow: document.documentElement.scrollWidth - window.innerWidth };
      });

      const check = async (label) => {
        const report = await measure();
        expect(report.pills.length, label).toBeGreaterThanOrEqual(7);
        for (const p of report.pills) {
          const n = `[${label}] "${p.text}"`;
          expect(p.height, `${n} is single-line`).toBeLessThan(p.lineHeight * 1.8);
          expect(p.overflowX, `${n} text fits pill (x)`).toBeLessThanOrEqual(0);
          expect(p.overflowY, `${n} text fits pill (y)`).toBeLessThanOrEqual(0);
          expect(p.left, `${n} inside content bounds (left)`).toBeGreaterThanOrEqual(p.bounds.left - 0.5);
          expect(p.right, `${n} inside content bounds (right)`).toBeLessThanOrEqual(p.bounds.right + 0.5);
          expect(p.right, `${n} inside viewport`).toBeLessThanOrEqual(width);
        }
        for (let a = 0; a < report.pills.length; a++) {
          for (let b = a + 1; b < report.pills.length; b++) {
            const A = report.pills[a], B = report.pills[b];
            const hit = A.left < B.right && B.left < A.right && A.top < B.bottom && B.top < A.bottom;
            expect(hit, `[${label}] "${A.text}" must not intersect "${B.text}"`).toBe(false);
          }
        }
        expect(report.docOverflow, `${label} no horizontal page overflow`).toBeLessThanOrEqual(0);
      };
      const shot = async (label) => {
        if (process.env.TALES_SHOT_DIR && i === 0) {
          await page.screenshot({ path: `${process.env.TALES_SHOT_DIR}/tales-${width}-${label}.png` });
        }
      };

      await check('default'); await shot('default');
      // Both toggles flipped (the "off" labels are the widest).
      await header.getByRole('button', { name: /^Pinyin/ }).click();
      await header.getByRole('button', { name: /^Unknown chars/ }).click();
      await check('toggled'); await shot('toggled');

      // Test-only DOM stress: much longer chip / toggle / control labels must
      // wrap whole pills or stack, never collide or overflow.
      await page.evaluate(() => {
        const longer = (el, txt) => { el.textContent = txt; };
        const pills = [...document.querySelectorAll('[data-tale-header] .mn-tale-chips .mn-pill')];
        longer(pills[0], 'HSK 2 · Intermediate');
        longer(pills[1], 'Short story');
        pills[2].textContent = '🎎 Leisure & hobbies';
        const [pin, unk] = document.querySelectorAll('.mn-tale-toggles .mn-pill');
        longer(pin, 'Pinyin annotations off');
        longer(unk, 'Unknown characters off');
        const [play, slow] = document.querySelectorAll('[data-tale-controls] .mn-pill');
        play.textContent = 'Play whole conversation';
        longer(slow, 'Slow playback off');
      });
      await check('long-labels'); await shot('long-labels');

      await page.getByText('‹ All tales').click();
      await expect(cards.first()).toBeVisible();
    }
  });
}
