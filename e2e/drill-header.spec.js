// Overlap guard for every drill (shared DrillHeader = SessionCrest, [data-drill-header]).
//  • exactly one shared header per drill; no absolutely positioned header icons
//  • header buttons / progress bar / counter never intersect each other or leave the viewport
//  • NO other visible interactive element or toast overlaps the header row from outside
//  • in answered states the correct-answer check never sits on an option's number badge
//  • the mid-drill rank toast sits below the header
// The owner-only audio flag is rendered via a localhost-only localStorage hook
// (hanzi_e2e_audio_admin) so BOTH the flag and the feedback button are present.
// Localhost + fresh isolated guest contexts only (no sign-in, no learner data).
import { test, expect } from '@playwright/test';
import { seedStudiedGuest, launchFocusedDrill, expectToday, dismissDrillIntroCurtain, advanceStudyCard } from './helpers.js';
import { HEADER_DRILLS } from './drillHeaderDrills.js';

// Full sweep only at the narrowest phone (CI runs one worker); the other four
// viewports run the representative drills below (Assemble word is at 390).
const FULL_SWEEP = [
  { name: '360x800', width: 360, height: 800 },
];
const SPOT_CHECK = [
  { name: '390x844', width: 390, height: 844 },
  { name: '412x915', width: 412, height: 915 },
  { name: 'tablet 820x1180', width: 820, height: 1180 },
  { name: 'desktop 1440x900', width: 1440, height: 900 },
];
const SPOT_DRILLS = ['recall', 'listening', 'pick-character', 'assemble-word', 'tone-gym'];
// Drills where the answered state MUST expose option tiles with a correct mark —
// proves the sweep really sees what it checks (no vacuous pass).
// Drills whose first answer grades a card, so the seeded rank toast MUST show (proves it is checked).
const TOAST_REQUIRED = ['listening', 'pick-character'];
const MUST_HAVE_OPTIONS = ['listening', 'pick-character', 'tone-gym'];
// Standalone surfaces (own screen, same SessionCrest, no owner flag / feedback).
const STANDALONE = ['tone-gym', 'notebook-copy'];

const rect = (r) => ({ l: r.x, t: r.y, r: r.x + r.width, b: r.y + r.height });
const hit = (a, b) => a.l < b.r - 0.5 && b.l < a.r - 0.5 && a.t < b.b - 0.5 && b.t < a.b - 0.5;

// One word short of 蛇 Snake (goal 20 → 10 words): the first graded card raises a REAL rank toast.
async function seedRankEdge(page) {
  await page.addInitScript(() => {
    const d = new Date();
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    localStorage.setItem('hanziSamurai_daily_words__hanziSamurai_save_guest', JSON.stringify({ date: key, count: 9 }));
    localStorage.setItem('hanziSamurai_studyActivity__hanziSamurai_save_guest', JSON.stringify({ [key]: 9 }));
  });
}

async function seed(page) {
  await seedStudiedGuest(page, { sessionLength: 4, studiedCount: 80 });
  await page.addInitScript(() => {
    localStorage.setItem('hanzi_words_studied', '2000'); // unlock the whole ladder
    localStorage.setItem('hanzi_e2e_audio_admin', '1');  // render the owner-only flag (localhost only)
    // Numbers & time needs the digit words studied: clone a seeded SRS entry for each.
    for (const key of ['hanziSamurai_save_guest', 'hanziSamurai_save']) {
      const save = JSON.parse(localStorage.getItem(key));
      const tmpl = Object.values(save.srsMap)[0];
      for (const d of ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十']) save.srsMap[d] ||= { ...tmpl };
      localStorage.setItem(key, JSON.stringify(save));
    }
  });
}

async function readHeader(page) {
  return page.evaluate(() => {
    const hdrs = document.querySelectorAll('[data-drill-header]');
    const header = hdrs[0];
    if (!header) return { count: 0 };
    const box = (el) => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; };
    const row = header.querySelector('.mn-session-crest-row');
    const parts = [];
    const add = (name, el) => { if (el) parts.push({ name, ...box(el) }); };
    add('close', header.querySelector('.mn-session-back'));
    add('bar', header.querySelector('.mn-session-crest-ink'));
    add('counter', header.querySelector('.mn-session-crest-count'));
    header.querySelectorAll('.mn-session-crest-slot.is-end button').forEach((b) => {
      add(`end:${b.getAttribute('aria-label') || b.textContent.trim() || 'button'}`, b);
    });
    const absolute = [...header.querySelectorAll('*')]
      .filter((el) => getComputedStyle(el).position === 'absolute' && el.closest('.mn-session-crest-row') && !el.closest('.mn-session-crest-ink'))
      .map((el) => `${el.tagName}.${el.className}`);

    // Anything interactive / toast-like OUTSIDE the header that paints over its row.
    const rowBox = row.getBoundingClientRect();
    const outside = [...document.querySelectorAll('button, a[href], [role="button"], [role="status"], [aria-live], input, select, textarea, [tabindex]:not([tabindex="-1"])')]
      .filter((el) => !header.contains(el))
      .filter((el) => {
        const cs = getComputedStyle(el);
        if (cs.visibility === 'hidden' || cs.display === 'none' || Number(cs.opacity) === 0) return false;
        const r = el.getBoundingClientRect();
        if (r.width < 2 || r.height < 2) return false;
        return r.left < rowBox.right - 0.5 && rowBox.left < r.right - 0.5 && r.top < rowBox.bottom - 0.5 && rowBox.top < r.bottom - 0.5;
      })
      .map((el) => `${el.tagName.toLowerCase()}[${el.getAttribute('aria-label') || el.textContent.trim().slice(0, 24)}]`);

    // Options + marks. Pseudo-elements have no box, so assert the design rule
    // directly: a numbered tile never carries a second corner check (::after).
    const opts = [...document.querySelectorAll('.mn-opt')].filter((o) => o.getBoundingClientRect().width > 0);
    const correct = opts.filter((o) => o.classList.contains('mn-opt-correct'));
    const stackedMarks = correct.filter((o) => {
      const keyed = o.hasAttribute('data-n') || o.querySelector('.mn-opt-key');
      return keyed && getComputedStyle(o, '::after').display !== 'none';
    }).length;
    // Real-DOM key badges must not intersect each other or the tile's other real marks.
    const keyOverlaps = [];
    for (const o of correct) {
      const keys = [...o.querySelectorAll('.mn-opt-key')].map((k) => k.getBoundingClientRect());
      for (let i = 0; i < keys.length; i++) for (let j = i + 1; j < keys.length; j++) {
        const a = keys[i], b = keys[j];
        if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) keyOverlaps.push('key/key');
      }
    }
    return {
      count: hdrs.length, parts, absolute, outside,
      header: box(header), vw: document.documentElement.clientWidth,
      optionCount: opts.length, correctCount: correct.length, stackedMarks, keyOverlaps,
    };
  });
}

// If a real rank toast is up, it must clear the header parts AND every option tile / key badge.
// Measures the visible card (role=status) and its outer wrapper, so the wrapper's
// pointer-events:none can't hide an overlap.
async function readToast(page) {
  return page.evaluate(async () => {
    const card = [...document.querySelectorAll('[role="status"]')].find((e) => /^(Rank|Goal) ·/.test(e.textContent.trim()));
    if (!card) return null;
    // Measure the settled layout: let the toast's entrance (and header/card enter) animations finish.
    const finite = document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity);
    await Promise.race([Promise.all(finite.map((a) => a.finished.catch(() => {}))), new Promise((r) => setTimeout(r, 800))]);
    const box = (el) => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; };
    const targets = [];
    document.querySelectorAll('[data-drill-header] button, [data-drill-header] .mn-session-crest-ink, [data-drill-header] .mn-session-crest-count')
      .forEach((el) => targets.push({ name: 'header', ...box(el) }));
    document.querySelectorAll('.mn-opt, .mn-opt-key').forEach((el) => {
      if (el.getBoundingClientRect().width > 0) targets.push({ name: el.className.includes('mn-opt-key') ? 'option key' : 'option tile', ...box(el) });
    });
    return { toast: box(card), wrapper: card.parentElement ? box(card.parentElement) : null, targets };
  });
}

function assertToastClear(t, label) {
  for (const el of [t.toast, t.wrapper].filter(Boolean)) {
    for (const x of t.targets) {
      expect(hit(rect(el), rect(x)), `${label}: rank toast overlaps ${x.name} toast=${JSON.stringify(el)} target=${JSON.stringify(x)}`).toBe(false);
    }
  }
}

function assertHeader(h, label, { study }) {
  expect(h.count, `${label}: exactly one shared drill header`).toBe(1);
  expect(h.absolute, `${label}: no absolutely positioned header icons`).toEqual([]);
  const names = h.parts.map((p) => p.name);
  // Handwriting's setup screen has no session length yet, so no track until it runs.
  const need = label.startsWith('Handwriting') ? ['close'] : ['close', 'bar'];
  expect(names, `${label}: close + progress bar present`).toEqual(expect.arrayContaining(need));
  if (study) {
    // Both owner flag and feedback must be rendered, or this guard can't catch the original bug.
    expect(names, `${label}: audio flag rendered`).toContain('end:Flag audio for re-recording');
    expect(names, `${label}: feedback rendered`).toContain('end:Send feedback');
  }
  for (const p of h.parts) {
    expect(p.x, `${label}: ${p.name} left edge`).toBeGreaterThanOrEqual(-0.5);
    expect(p.x + p.width, `${label}: ${p.name} right edge in viewport`).toBeLessThanOrEqual(h.vw + 0.5);
  }
  for (let i = 0; i < h.parts.length; i++) {
    for (let j = i + 1; j < h.parts.length; j++) {
      expect(hit(rect(h.parts[i]), rect(h.parts[j])), `${label}: ${h.parts[i].name} overlaps ${h.parts[j].name}`).toBe(false);
    }
  }
  expect(h.outside, `${label}: nothing outside the header overlaps it`).toEqual([]);
}

async function sweepDrill(page, d) {
  await page.goto('/app/index.html');
  await expectToday(page);
  const study = !STANDALONE.includes(d.id);
  // Throws if the drill can't open — no silent skips.
  await launchFocusedDrill(page, { ...d, dismissIntro: study });
  if (!study) await dismissDrillIntroCurtain(page);
  if (!study) await expect(page.locator('[data-drill-header]')).toBeVisible({ timeout: 10_000 });
  assertHeader(await readHeader(page), `${d.label} (opened)`, { study });

  // Answered state: pick the first option if the drill has option tiles.
  const opt = page.locator('.mn-opt').first();
  const hasOptions = await opt.isVisible({ timeout: 1500 }).catch(() => false);
  if (hasOptions) {
    await opt.click();
    const marked = page.locator('.mn-opt-correct').first();
    if (MUST_HAVE_OPTIONS.includes(d.id)) {
      await expect(marked, `${d.label}: correct mark shown after answering`).toBeVisible({ timeout: 5000 });
    } else {
      await marked.waitFor({ state: 'visible', timeout: 1500 }).catch(() => {}); // multi-step drills mark later
    }
    await page.waitForTimeout(450); // let the badge animation settle
    const h = await readHeader(page);
    assertHeader(h, `${d.label} (answered)`, { study });
    if (MUST_HAVE_OPTIONS.includes(d.id)) expect(h.correctCount, `${d.label}: sees the correct mark`).toBeGreaterThan(0);
    expect(h.stackedMarks, `${d.label}: check badge must not sit on the number badge`).toBe(0);
    expect(h.keyOverlaps, `${d.label}: key badges overlap`).toEqual([]);
  } else {
    expect(MUST_HAVE_OPTIONS, `${d.label} was expected to show option tiles`).not.toContain(d.id);
  }
  // Real rank toast: the seeded count is one word short of 蛇, so advancing past the
  // first graded card raises it. Check it over the next card, then over its answered state.
  if (study) {
    // Bounded: advanceStudyCard can wait on multi-step drills; a stall just means no toast to check.
    await Promise.race([advanceStudyCard(page).catch(() => false), page.waitForTimeout(8000)]);
    let toast = null;
    for (let i = 0; i < 12 && !toast; i++) { toast = await readToast(page).catch(() => null); if (!toast) await page.waitForTimeout(200); }
    if (toast) {
      assertToastClear(toast, `${d.label} (toast over next card)`);
      const next = page.locator('.mn-opt').first();
      if (await next.isVisible().catch(() => false)) {
        await next.click().catch(() => {});
        await page.waitForTimeout(450);
        const again = await readToast(page).catch(() => null);
        if (again) assertToastClear(again, `${d.label} (toast over answered state)`);
      }
    }
    console.log(`[toast] ${d.label}: ${toast ? 'checked' : 'not raised'}`);
    if (TOAST_REQUIRED.includes(d.id)) expect(toast, `${d.label}: real rank toast must appear`).toBeTruthy();
    return { hasOptions, toast: !!toast };
  }
  return { hasOptions, toast: false };
}

for (const vp of [...FULL_SWEEP, ...SPOT_CHECK]) {
  const full = FULL_SWEEP.includes(vp);
  const drills = full ? HEADER_DRILLS : HEADER_DRILLS.filter((d) => SPOT_DRILLS.includes(d.id));
  test.describe(`overlap sweep @ ${vp.name}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    for (const d of drills) {
      test(`${d.label}: header + answered-state marks do not overlap`, async ({ page, baseURL }) => {
        expect(new URL(baseURL).hostname).toMatch(/^(localhost|127\.0\.0\.1)$/);
        await seed(page);
        await seedRankEdge(page);
        const { hasOptions } = await sweepDrill(page, d);
        if (MUST_HAVE_OPTIONS.includes(d.id)) expect(hasOptions).toBe(true);
      });
    }

    test('rank toast sits below the header', async ({ page }, testInfo) => {
      await seed(page);
      await seedRankEdge(page);
      await page.goto('/app/index.html');
      await expectToday(page);
      await launchFocusedDrill(page, { skill: 'Listening', label: 'Word listening' });
      const toast = page.locator('[role="status"]').filter({ hasText: /Rank ·/ });
      for (let i = 0; i < 8 && !(await toast.isVisible().catch(() => false)); i++) {
        await page.locator('.mn-stage .mn-opt').nth(i % 3).click({ timeout: 3000 }).catch(() => {});
        await page.waitForTimeout(400);
        if (await toast.isVisible().catch(() => false)) break;
        await page.getByRole('button', { name: /^Continue/ }).click({ timeout: 2000 }).catch(() => {});
        await page.waitForTimeout(500);
      }
      await expect(toast, 'rank toast must appear (not a vacuous pass)').toBeVisible({ timeout: 5000 });
      const h = await readHeader(page);
      const tb = await toast.boundingBox();
      expect(tb.y, 'toast starts below the header').toBeGreaterThanOrEqual(h.header.y + h.header.height - 0.5);
      for (const p of h.parts) expect(hit(rect(tb), rect(p)), `toast overlaps ${p.name}`).toBe(false);
      await page.screenshot({ path: testInfo.outputPath('rank-toast.png') });
    });
  });
}
