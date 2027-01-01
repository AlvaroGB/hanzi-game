// Phone dock across CARD CHANGES (regression, 1 Jan 2027, Álvaro's OnePlus 13 recording):
// after Got it / Continue the rating bar / Continue jumped up to the bottom of the card
// while the old card slid out and the new one slid in, and its opaque box covered the
// lower part of the new card, so the card looked cut off horizontally.
// Root cause: .mn-stage-foot lived inside CardSwap's keyed inner node, which animates a
// transform (translateX) on leave/enter; a transformed ancestor becomes the containing
// block for position:fixed, so bottom:0 meant the bottom of that node (the card).
// Also: the "Cloud sync failed" toast sat at the viewport bottom ON TOP of the dock.
// Why e2e/dock-stable.spec.js missed it: it sampled only the answer/reveal animation of
// ONE card and never advanced to the next card, which is when CardSwap animates.
// Here: real phone conditions (touch + isMobile, 412x915, dark), every catalogue drill,
// per-animation-frame rect sampling from the advance tap until the next card is idle,
// for two consecutive card changes. Asserts:
//   - the dock top varies by <= 1px and stays pinned to the viewport bottom;
//   - the dock never overlaps the card (its top >= card bottom - 1);
//   - the card never clips its content (card bottom >= content bottom, unless scrollable);
//   - the dock is not inside the animated CardSwap subtree;
//   - with the cloud-sync toast visible, the toast sits above the dock and does not overlap it.
// Localhost + isolated guest contexts only.
import { test, expect } from '@playwright/test';
import { seedStudiedGuest, launchFocusedDrill, expectToday } from './helpers.js';
import { HEADER_DRILLS } from './drillHeaderDrills.js';

const VP = { width: 412, height: 915 };
// Separate screens (Tone gym, Handwriting) that don't render the Study action dock.
const NO_DOCK_DRILLS = new Set(['tone-gym', 'notebook-copy']);

async function installLogger(page) {
  await page.addInitScript(() => {
    window.__dockLog = [];
    window.__dockRec = false;
    const r = (el) => { if (!el) return null; const b = el.getBoundingClientRect(); return { top: b.top, bottom: b.bottom, height: b.height }; };
    const tick = () => {
      try {
        if (window.__dockRec) {
          const dock = document.querySelector('.mn-stage-foot');
          const swap = document.querySelector('.mn-card-swap-unit');
          const cards = [...document.querySelectorAll('.mn-stage .mn-card-lg')].filter((c) => !c.parentElement.closest('.mn-card-lg'));
          const toast = [...document.querySelectorAll('[role=status]')].find((e) => /Cloud sync/.test(e.textContent || ''));
          const cardInfo = cards.map((card) => {
            let cb = card.getBoundingClientRect().top;
            for (const el of card.querySelectorAll('*')) {
              const cs = getComputedStyle(el);
              if (cs.position === 'fixed') continue;
              const b = el.getBoundingClientRect();
              if (b.height > 0 && b.width > 0 && b.bottom > cb) cb = b.bottom;
            }
            const cs = getComputedStyle(card);
            // A card only clips when it (or its slot) hides overflow; .mn-card-lg is
            // overflow:visible, so content may legitimately paint past its box
            // (e.g. New character's stroke animation) without being cut.
            const slot = card.parentElement;
            const clips = [cs.overflowY, slot ? getComputedStyle(slot).overflowY : 'visible'].some((o) => o !== 'visible');
            const scrollable = !clips || (/(auto|scroll)/.test(cs.overflowY) && card.scrollHeight > card.clientHeight);
            return { rect: r(card), contentBottom: cb, scrollable };
          });
          window.__dockLog.push({
            t: Math.round(performance.now()),
            dock: r(dock),
            vh: window.innerHeight,
            phase: swap?.getAttribute('data-card-phase') || null,
            inSwap: dock ? !!dock.closest('.mn-card-swap-unit') : null,
            cards: cardInfo,
            toast: r(toast),
            stageScrollable: [...document.querySelectorAll('.mn-scroll, .mn-stage')].some((el) => el.scrollHeight > el.clientHeight + 1),
          });
        }
      } catch { /* */ }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

async function visibleFootButton(page, re) {
  const bs = page.locator('.mn-stage-foot button');
  const n = await bs.count();
  for (let i = 0; i < n; i++) {
    const b = bs.nth(i);
    const txt = ((await b.textContent().catch(() => '')) || '').trim();
    if (!re.test(txt)) continue;
    if (!(await b.isVisible().catch(() => false))) continue;
    const hidden = await b.evaluate((e) => !!e.closest('[aria-hidden="true"]')).catch(() => true);
    if (hidden) continue;
    return b;
  }
  return null;
}

async function tapEl(page, b) {
  const bb = await b.boundingBox();
  if (!bb) return false;
  await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
  return true;
}

// Answer the current card so an advance control (Continue / Got it) shows in the dock.
async function answerCard(page) {
  for (let i = 0; i < 14; i++) {
    if (await visibleFootButton(page, /^(Continue|Got it|Next)/)) return true;
    const reveal = (await visibleFootButton(page, /Show answer|Done reading|Show the character|Show meaning|Show me/i))
      || (await page.locator('.mn-stage .mn-card-lg button', { hasText: /^Show me$/ }).first().isVisible().catch(() => false)
        ? page.locator('.mn-stage .mn-card-lg button', { hasText: /^Show me$/ }).first() : null);
    if (reveal) { await tapEl(page, reveal); await page.waitForTimeout(450); continue; }
    const keys = page.locator('[data-numtime-keypad] button');
    if (await keys.count()) { await tapEl(page, keys.nth(1)); await page.waitForTimeout(250); continue; }
    const rackFirst = page.locator('.mn-stage .mn-card-lg button[data-n]:not([disabled])');
    const opts = (await rackFirst.count()) ? page.locator('xpath=//none') : page.locator('.mn-stage .mn-card-lg button.mn-opt, .mn-stage .mn-card-lg .mn-hanzi-grid > button, .mn-stage .mn-card-lg button.mn-row-tap');
    if (await opts.count()) { await tapEl(page, opts.first()).catch(() => {}); await page.waitForTimeout(450); continue; }
    // Tile drills (dictation, build the word, match twins, tone marks): tap rack
    // tiles in turn; wrong placements are fine, the card still grades.
    const rack = page.locator('.mn-stage .mn-card-lg button[data-n]:not([disabled])');
    const tiles = (await rack.count()) ? rack : page.locator('.mn-stage .mn-card-lg button:not([disabled]):not([aria-label^="Slot"]):not([aria-label*="Play" i])')
      .filter({ hasNotText: /Slow|Show|Replay|Pinyin|Done/i });
    const nt = await tiles.count();
    if (nt) {
      // Tile modes answer to digit keys (TILE_MODES in Study.jsx); more reliable than tapping small tiles.
      const twoStep = await page.locator('.mn-stage .mn-card-lg button[aria-label^="Label slot"]').count();
      if (!twoStep) await page.keyboard.press(String((i % Math.min(nt, 4)) + 1));
      await page.waitForTimeout(300);
      if (await visibleFootButton(page, /^(Continue|Got it|Next)/)) return true;
      // Match twins places a label on click, but a touch that moves >=8px becomes a
      // drag and suppresses the click; a synthetic click is deterministic here.
      if (await rack.count()) {
        await tiles.nth(i % nt).tap({ timeout: 2000 }).catch(() => {});
        // Match twins is two-step: tap a label, then tap a character slot.
        // Only EMPTY slots: tapping a filled slot pops its label back out.
        const slot = page.locator('.mn-stage .mn-card-lg button[aria-label^="Label slot"]:not([disabled])').filter({ hasText: /^\s*$/ }).first();
        if (await slot.isVisible().catch(() => false)) { await page.waitForTimeout(150); await slot.tap({ timeout: 2000 }).catch(() => {}); }
      }
      else await tiles.nth(i % nt).tap({ timeout: 2000 }).catch(() => {});
      await page.waitForTimeout(300);
      continue;
    }
    await page.waitForTimeout(300);
  }
  return !!(await visibleFootButton(page, /^(Continue|Got it|Next)/));
}

function checkFrames(log, label, expect) {
  const frames = log.filter((f) => f.dock && f.dock.height > 0);
  expect(frames.length, `${label}: sampled frames`).toBeGreaterThan(10);
  const tops = frames.map((f) => f.dock.top);
  const range = Math.max(...tops) - Math.min(...tops);
  expect(range, `${label}: dock top range ${Math.min(...tops)}..${Math.max(...tops)}`).toBeLessThanOrEqual(1);
  for (const f of frames) {
    expect(Math.abs(f.dock.bottom - f.vh), `${label}: dock pinned to viewport bottom`).toBeLessThanOrEqual(1);
    expect(f.inSwap, `${label}: dock must not live inside the animated CardSwap subtree`).toBe(false);
    for (const c of f.cards) {
      if (!c.rect || c.rect.height <= 0) continue;
      // The card BOX may extend below the dock when the stage scrolls (tall
      // answered cards such as Opposites); what matters is that the card's
      // content is not covered by the dock. Content below the dock is only OK
      // when a scroller can bring it above the dock.
      if (!f.stageScrollable) {
        expect(f.dock.top, `${label}: dock covers card content (phase ${f.phase})`).toBeGreaterThanOrEqual(c.contentBottom - 1);
      }
      if (!c.scrollable) {
        expect(c.contentBottom - c.rect.bottom, `${label}: card clips its content (phase ${f.phase})`).toBeLessThanOrEqual(1);
      }
    }
    if (f.toast) {
      expect(f.toast.bottom, `${label}: toast overlaps the dock`).toBeLessThanOrEqual(f.dock.top + 0.5);
    }
  }
  return { range, phases: [...new Set(frames.map((f) => f.phase))] };
}

async function advanceAndSample(page, label) {
  const adv = await visibleFootButton(page, /^(Continue|Got it|Next)/);
  expect(adv, `${label}: advance control in dock`).toBeTruthy();
  await page.evaluate(() => { window.__dockLog = []; window.__dockRec = true; });
  await tapEl(page, adv);
  // leave (300) + hold + enter (400) + settle
  await page.waitForTimeout(1500);
  const log = await page.evaluate(() => { window.__dockRec = false; return window.__dockLog; });
  return checkFrames(log, label, expect);
}

for (const d of HEADER_DRILLS) {
  test.describe(`dock across card changes @ 412x915 touch — ${d.id}`, () => {
    test.use({ viewport: VP, hasTouch: true, isMobile: true, deviceScaleFactor: 3.5, colorScheme: 'dark' });
    test('dock stays pinned and the next card is never covered or clipped', async ({ page, baseURL }) => {
      test.setTimeout(120_000);
      expect(new URL(baseURL).hostname).toMatch(/^(localhost|127\.0\.0\.1)$/);
      await seedStudiedGuest(page, { sessionLength: 8, studiedCount: 80 });
      await page.addInitScript(() => {
        localStorage.setItem('hanzi_words_studied', '2000');
        // Numbers & time needs the digit words studied (same seed as drill-header.spec.js).
        for (const key of ['hanziSamurai_save_guest', 'hanziSamurai_save']) {
          const save = JSON.parse(localStorage.getItem(key));
          const tmpl = Object.values(save.srsMap)[0];
          for (const dgt of ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十']) save.srsMap[dgt] ||= { ...tmpl };
          localStorage.setItem(key, JSON.stringify(save));
        }
      });
      await installLogger(page);
      await page.goto('/app/index.html');
      await expectToday(page);
      try {
        await launchFocusedDrill(page, d);
      } catch (e) {
        // Tone gym and Handwriting are separate screens without the Study dock.
        if (NO_DOCK_DRILLS.has(d.id)) { test.info().annotations.push({ type: 'skip-reason', description: 'no Study dock' }); return; }
        throw e;
      }
      if (NO_DOCK_DRILLS.has(d.id) && !(await page.locator('.mn-stage-foot').count())) return;
      await page.waitForTimeout(500);
      const withToast = d.id === 'speed-reading';
      if (withToast) {
        await page.evaluate(() => window.dispatchEvent(new Event('cloud-save-error')));
        await expect(page.getByRole('status').filter({ hasText: 'Cloud sync failed' })).toBeVisible();
      }
      let advanced = 0;
      const phases = new Set();
      for (let card = 0; card < 2; card++) {
        const ok = await answerCard(page);
        if (!ok) break;
        if (withToast) await page.evaluate(() => window.dispatchEvent(new Event('cloud-save-error')));
        const res = await advanceAndSample(page, `${d.id} card ${card + 1}`);
        res.phases.forEach((p) => phases.add(p));
        advanced++;
      }
      expect(advanced, `${d.id}: advanced at least one card`).toBeGreaterThanOrEqual(1);
      // The transition must actually have been sampled.
      expect([...phases].some((p) => p === 'leave' || p === 'enter'), `${d.id}: sampled the card transition, phases=${[...phases]}`).toBe(true);
    });
  });
}
