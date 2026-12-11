// Drill viewport-fit sweep: for every card (front, and again after reveal /
// answer) record how far the lowest VISIBLE element in the study stage sits
// below the viewport (bottom − innerHeight). ≤ 0 means "fits, no scroll".
//
// Measures element rects, not scrollHeight: on desktop `.mn-stage` clips
// overflow, so a spilled card reports a tidy scrollHeight while its rating row
// is simply cut off. Overflow clipping by ancestors INSIDE the stage (reveal
// shells, collapsed CTAs) is honoured; the stage's own clip is not.
//
// Env: FIT_OUT=<jsonl file> (results), FIT_SHOTS=<dir> (screenshots),
//      FIT_VP=<name filter>, FIT_ONLY=<scenario filter>.
import fs from 'node:fs';
import path from 'node:path';
import { test } from '@playwright/test';
import {
  seedStudiedGuest,
  expectToday,
  launchFocusedDrill,
  startSmartMix,
  waitCardInteractive,
  isStudyResults,
  dismissDrillIntroCurtain,
} from '../../e2e/helpers.js';

const VIEWPORTS = [
  { name: '1366x768', width: 1366, height: 768 },
  { name: '1440x900', width: 1440, height: 900 },
  { name: '1920x1080', width: 1920, height: 1080 },
  { name: '390x844', width: 390, height: 844, mobile: true },
  { name: '375x667', width: 375, height: 667, mobile: true },
];

const SCENARIOS = [
  { name: 'smart-mix', smart: true, cards: 14 },
  { name: 'recall', skill: 'Recall', label: 'Recall meaning', cards: 3 },
  { name: 'recall-produce', skill: 'Recall', label: 'Recall word', cards: 3 },
  { name: 'char-meaning', skill: 'Recall', label: 'Character meaning', cards: 2 },
  { name: 'measure-word', skill: 'Recall', label: 'Measure words', cards: 2 },
  { name: 'listening', skill: 'Listening', label: 'Word listening', cards: 2 },
  { name: 'listen-choice', skill: 'Listening', label: 'Which word', cards: 2 },
  { name: 'listen-sentence', skill: 'Listening', label: 'Sentence listening', cards: 2 },
  { name: 'tone-match', skill: 'Phonetics', label: 'Tone match', cards: 2 },
  { name: 'tone-marks', skill: 'Phonetics', label: 'Tone marks', cards: 2 },
  { name: 'cloze', skill: 'Reading', label: 'Cloze', cards: 3 },
  { name: 'in-context', skill: 'Reading', label: 'In context', cards: 2 },
  { name: 'sentence-builder', skill: 'Reading', label: 'Sentence builder', cards: 2 },
  { name: 'writing', skill: 'Writing', label: 'Stroke order', cards: 2 },
  { name: 'pick-character', skill: 'Writing', label: 'Pick the character', cards: 2 },
  { name: 'production', skill: 'Production', label: 'Say it out loud', cards: 2 },
  { name: 'grammar', skill: 'Reading', label: 'Grammar points', cards: 4 },
];

const BLOCKED = /fonts\.googleapis|fonts\.gstatic|accounts\.google|jsdelivr/;

const OUT = process.env.FIT_OUT || '';
const SHOTS = process.env.FIT_SHOTS || '';
const record = (row) => { if (OUT) fs.appendFileSync(OUT, `${JSON.stringify(row)}\n`); };

async function measure(page) {
  return page.evaluate(() => {
    const H = window.innerHeight;
    const W = window.innerWidth;
    const stage = document.querySelector('.mn-stage');
    if (!stage) return null;
    // Fit means "fits at scroll 0" — undo any focus-driven scroll first.
    window.scrollTo(0, 0);
    for (const n of [stage, document.querySelector('.mn-scroll'), document.scrollingElement]) {
      if (n) n.scrollTop = 0;
    }
    const painted = (el) => {
      for (let n = el; n && n !== document.documentElement; n = n.parentElement) {
        const cs = getComputedStyle(n);
        if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) < 0.05) return false;
      }
      return true;
    };
    const LEAFY = new Set(['BUTTON', 'INPUT', 'TEXTAREA', 'svg', 'CANVAS', 'IMG']);
    let worst = -Infinity; let worstEl = '';
    let right = -Infinity;
    let rate = null;
    for (const el of stage.querySelectorAll('*')) {
      if (!(el.children.length === 0 || LEAFY.has(el.tagName))) continue;
      if (el.tagName !== 'svg' && el.closest('svg')) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) continue;
      let top = r.top; let bottom = r.bottom;
      for (let n = el.parentElement; n && n !== stage; n = n.parentElement) {
        const cs = getComputedStyle(n);
        if (cs.overflowY !== 'visible') {
          const pr = n.getBoundingClientRect();
          top = Math.max(top, pr.top); bottom = Math.min(bottom, pr.bottom);
        }
      }
      if (bottom - top < 1) continue;
      if (!painted(el)) continue;
      const spill = bottom - H;
      if (spill > worst) {
        worst = spill;
        worstEl = `${el.tagName.toLowerCase()}.${String(el.className?.baseVal ?? el.className).split(' ').slice(0, 2).join('.')} "${(el.textContent || '').trim().slice(0, 24)}"`;
      }
      right = Math.max(right, r.right - W);
      if (el.classList.contains('mn-rate-btn') || el.closest('.mn-rate-btn')) {
        rate = Math.max(rate ?? -Infinity, bottom - H);
      }
    }
    const head = document.querySelector('.mn-drill-head-name')?.textContent?.trim() || '';
    const batch = document.querySelector('[data-batch-header]')?.textContent?.trim() || '';
    return {
      spill: Math.round(worst), worstEl, right: Math.round(right), rate: rate == null ? null : Math.round(rate),
      head, batch, word: stage.getAttribute('data-word-id') || '',
    };
  });
}

async function painted(locator) {
  return locator.evaluate((el) => {
    for (let n = el; n && n !== document.documentElement; n = n.parentElement) {
      const cs = getComputedStyle(n);
      if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) < 0.05) return false;
    }
    const r = el.getBoundingClientRect();
    return r.width > 4 && r.height > 4;
  }).catch(() => false);
}

async function visibleBtn(page, name) {
  const b = page.getByRole('button', { name }).first();
  if (!(await b.isVisible().catch(() => false))) return null;
  return (await painted(b)) ? b : null;
}

const settle = (page, ms = 700) => page.waitForTimeout(ms);

// Reveal / answer the current card. Returns a short tag for what was done.
async function revealCard(page) {
  for (const name of [/^Show answer$/, /^Show the character$/, /^Show meaning$/]) {
    const b = await visibleBtn(page, name);
    if (b) {
      await b.click();
      await settle(page);
      // Teach: character → meaning is a second step.
      const m = await visibleBtn(page, /^Show meaning$/);
      if (m) { await m.click(); await settle(page); }
      return 'reveal';
    }
  }
  const opt = page.locator('.mn-stage .mn-opt:not([disabled])').first();
  if (await opt.isVisible().catch(() => false)) {
    await opt.click().catch(() => {});
    await settle(page, 900);
    return 'option';
  }
  // Tile modes (sentence builder, tone marks, assemble, dictation…): tap
  // unlabeled rack tiles (never the Slow pill, speaker or CTAs) until the card grades itself and offers Continue / a grade.
  for (let n = 0; n < 12; n++) {
    if (await visibleBtn(page, /^(Continue|Got it|Good)$/)) break;
    const tile = page.locator('.mn-stage .mn-drill-panel-body button:not([disabled]):not([aria-label]):not(.mn-pill):not(.mn-listen-disc):not(.mn-disclosure-toggle):not(.mn-cta)').first();
    if (!(await tile.isVisible().catch(() => false))) break;
    await tile.click().catch(() => {});
    await settle(page, 220);
  }
  await settle(page, 700);
  return 'tiles';
}

async function advance(page) {
  for (const name of [/^Continue$/, /^(Got it|Good)$/, /^Next$/]) {
    const b = await visibleBtn(page, name);
    if (b) { await b.click(); await waitCardInteractive(page); await settle(page, 400); return true; }
  }
  // Writing quiz etc.: give up on the card via Space / Enter.
  await page.keyboard.press('Enter').catch(() => {});
  await settle(page, 500);
  const g = await visibleBtn(page, /^(Got it|Good|Continue)$/);
  if (g) { await g.click(); await waitCardInteractive(page); await settle(page, 400); return true; }
  return false;
}

async function snap(page, vp, sc, i, phase) {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: path.join(SHOTS, `${vp.name}_${sc.name}_${i}_${phase}.png`) }).catch(() => {});
}

// Viewports run in two groups that share one session each (desktop: plain
// context; phones: touch + mobile emulation) — every card is measured at each
// size of its group by resizing in place, which keeps the sweep tractable.
// Groups start at their SMALLEST size, so anything sized once at mount (the
// Writing canvas) is sized for the tightest window.
const GROUPS = [
  { name: 'desktop', vps: VIEWPORTS.filter((v) => !v.mobile).sort((a, b) => a.height - b.height) },
  { name: 'phone', vps: VIEWPORTS.filter((v) => v.mobile).sort((a, b) => a.height - b.height), mobile: true },
];

async function measureAll(page, vps, base) {
  for (const vp of vps) {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await settle(page, 350);
    const m = await measure(page);
    if (m) { const { scName, ...rest } = base; record({ vp: vp.name, ...rest, ...m }); }
    await snap(page, vp, base.scName, base.i, base.phase);
  }
  // Leave the page at the group's first (smallest) size between steps.
  await page.setViewportSize({ width: vps[0].width, height: vps[0].height });
}

for (const group of GROUPS) {
  const vps = group.vps.filter((v) => !process.env.FIT_VP || v.name.includes(process.env.FIT_VP));
  if (!vps.length) continue;
  for (const sc of SCENARIOS) {
    if (process.env.FIT_ONLY && !process.env.FIT_ONLY.split(',').includes(sc.name)) continue;
    test(`${group.name} ${sc.name}`, async ({ browser }) => {
      const first = vps[0];
      const context = await browser.newContext({
        viewport: { width: first.width, height: first.height },
        ...(group.mobile ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : {}),
        colorScheme: 'dark',
      });
      const page = await context.newPage();
      await page.route(BLOCKED, (r) => r.abort());
      await seedStudiedGuest(page, { sessionLength: sc.cards + 2, studiedCount: 80 });
      // Unlock the whole ladder so focused drills are launchable.
      await page.addInitScript(() => { try { localStorage.setItem('hanzi_words_studied', '1200'); } catch {} });
      await page.goto('/app/index.html');
      await expectToday(page);
      try {
        if (sc.smart) await startSmartMix(page);
        else await launchFocusedDrill(page, { skill: sc.skill, label: sc.label });
      } catch (e) {
        for (const vp of vps) record({ vp: vp.name, sc: sc.name, error: `launch: ${String(e.message).slice(0, 80)}` });
        await context.close();
        return;
      }
      await waitCardInteractive(page);
      for (let i = 0; i < sc.cards; i++) {
        if (await isStudyResults(page)) break;
        await dismissDrillIntroCurtain(page);
        await settle(page, 450);
        if (!(await page.locator('.mn-stage').count())) break;
        await measureAll(page, vps, { sc: sc.name, scName: sc, i, phase: 'front' });
        const how = await revealCard(page);
        await measureAll(page, vps, { sc: sc.name, scName: sc, i, phase: 'back', how });
        // Disclosures ("See the full rule"): the expanded state must fit too.
        const disc = page.locator('.mn-stage .mn-disclosure-toggle[aria-expanded="false"]').first();
        if (await disc.isVisible().catch(() => false)) {
          await disc.click();
          await settle(page, 500);
          await measureAll(page, vps, { sc: sc.name, scName: sc, i, phase: 'expanded', how });
        }
        if (!(await advance(page))) break;
      }
      await context.close();
    });
  }
}
