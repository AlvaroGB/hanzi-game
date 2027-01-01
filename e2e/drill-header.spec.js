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
const SPOT_DRILLS = ['recall', 'listening', 'pick-character', 'assemble-word', 'tone-gym', 'in-context', 'listen-choice'];
// Drills where the answered state MUST expose option tiles with a correct mark —
// proves the sweep really sees what it checks (no vacuous pass).
// Drills whose first answer grades a card, so the seeded rank toast MUST show (proves it is checked).
const TOAST_REQUIRED = ['listening', 'pick-character'];
const MUST_HAVE_OPTIONS = ['listening', 'pick-character', 'tone-gym'];
// Drills whose answer list is full-width rows — proves the row check below really measures them.
const MUST_HAVE_ROWS = ['in-context', 'listen-choice'];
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

// ── Answer-badge probe ──────────────────────────────────────────────────────
// The check / cross badge is a ::before pseudo-element (or a real .mn-opt-key),
// and pseudo-elements have no box. So, in the page and only for the duration of
// the measurement, hide the tile's ::before and insert a real <span> probe as the
// tile's first child carrying the pseudo's computed layout (display, size, margin,
// flex props). It lands exactly where the pseudo does; we read its rect, then
// remove it. Reports, for EVERY visible keyed correct/wrong option, the badge box,
// the tile box, and the boxes of all real content (text ranges + leaf elements).
async function measureBadges(page) {
  return page.evaluate(() => {
    const visible = (el) => {
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return cs.visibility !== 'hidden' && cs.display !== 'none' && r.width > 0 && r.height > 0;
    };
    const box = (r) => ({ l: r.left, t: r.top, r: r.right, b: r.bottom });
    const CROSS = 'M7 7l10 10M17 7L7 17';
    const CHECK = 'M6 12.6l4 4L18 8';
    const style = document.createElement('style');
    style.textContent = '[data-badge-probe-host]::before{display:none !important}';
    document.head.appendChild(style);
    const out = [];
    try {
      const tiles = [...document.querySelectorAll('.mn-opt-wrong, .mn-opt-correct')].filter(visible);
      for (const tile of tiles) {
        const realKey = tile.querySelector('.mn-opt-key');
        if (!realKey && !tile.hasAttribute('data-n')) continue; // unkeyed tiles keep the corner check
        const kind = tile.classList.contains('mn-opt-wrong') ? 'wrong' : 'correct';
        let probe = null;
        let badgeEl = realKey;
        let img;
        if (realKey) {
          img = getComputedStyle(realKey).backgroundImage;
        } else {
          const cs = getComputedStyle(tile, '::before');
          img = cs.backgroundImage;
          probe = document.createElement('span');
          // Copy the pseudo's FULL computed style so the probe lays out exactly like it
          // (a whitelist would miss e.g. a stray block margin). Motion is irrelevant here.
          for (const name of cs) {
            if (/^(animation|transition)/.test(name)) continue;
            probe.style.setProperty(name, cs.getPropertyValue(name));
          }
          tile.setAttribute('data-badge-probe-host', '');
          tile.insertBefore(probe, tile.firstChild);
          badgeEl = probe;
        }
        const badge = box(badgeEl.getBoundingClientRect());
        // Real content: text-node ranges and leaf elements (svg/img/empty-text leaves excluded if invisible).
        const content = [];
        const walker = document.createTreeWalker(tile, NodeFilter.SHOW_TEXT);
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
          if (!n.textContent.trim() || probe?.contains(n) || badgeEl.contains(n)) continue;
          if (!visible(n.parentElement)) continue;
          const rg = document.createRange(); rg.selectNodeContents(n);
          for (const r of rg.getClientRects()) if (r.width > 0 && r.height > 0) content.push({ what: `text "${n.textContent.trim().slice(0, 16)}"`, ...box(r) });
        }
        for (const el of tile.querySelectorAll('svg, img, canvas')) {
          if (badgeEl.contains(el) || !visible(el)) continue;
          content.push({ what: el.tagName.toLowerCase(), ...box(el.getBoundingClientRect()) });
        }
        const tr = tile.getBoundingClientRect();
        // Gap from the badge to its neighbour: the nearest content on the badge's own row
        // (vertical overlap >= 4px), else the nearest content below it in the same column.
        const ov = (a0, a1, b0, b1) => Math.min(a1, b1) - Math.max(a0, b0);
        const rowGaps = content.filter((c) => ov(badge.t, badge.b, c.t, c.b) >= 4).map((c) => Math.max(c.l - badge.r, badge.l - c.r, 0));
        const colGaps = content.filter((c) => ov(badge.l, badge.r, c.l, c.r) >= 4).map((c) => Math.max(c.t - badge.b, badge.t - c.b, 0));
        const gap = rowGaps.length ? { mode: 'row', d: Math.min(...rowGaps) }
          : colGaps.length ? { mode: 'col', d: Math.min(...colGaps) } : { mode: 'none', d: 0 };
        out.push({ gap,
          kind, glyph: img.includes(CROSS) ? 'cross' : img.includes(CHECK) ? 'check' : 'other',
          badge, tile: box(tr), tileW: tr.width, tileH: tr.height,
          rel: { dx: badge.l - tr.left, dy: badge.t - tr.top }, content,
        });
        if (probe) { probe.remove(); tile.removeAttribute('data-badge-probe-host'); }
      }
    } finally {
      document.querySelectorAll('[data-badge-probe-host]').forEach((e) => e.removeAttribute('data-badge-probe-host'));
      style.remove();
    }
    return out;
  });
}

// Every visible keyed wrong option shows the cross; the correct one the check; the
// badge sits inside its tile, hits none of the tile's real content, and (same-size
// tiles) occupies the same relative spot as the green check.
function assertBadges(list, label) {
  const inside = (a, t) => a.l >= t.l - 0.5 && a.r <= t.r + 0.5 && a.t >= t.t - 0.5 && a.b <= t.b + 0.5;
  const correct = list.find((m) => m.kind === 'correct');
  for (const m of list) {
    expect(m.glyph, `${label}: ${m.kind} badge glyph`).toBe(m.kind === 'wrong' ? 'cross' : 'check');
    expect(m.badge.r - m.badge.l, `${label}: ${m.kind} badge width`).toBeCloseTo(22, 0);
    expect(m.badge.b - m.badge.t, `${label}: ${m.kind} badge height`).toBeCloseTo(22, 0);
    expect(inside(m.badge, m.tile), `${label}: ${m.kind} badge inside tile ${JSON.stringify([m.badge, m.tile])}`).toBe(true);
    // Text range rects are the glyph EM box, which CJK fonts let poke past the ink
    // (~1px on small text, several px on big hero glyphs). Inset each by 2px or 10% of its
    // size, whichever is larger, so only a real intrusion on the ink counts.
    const badgeRect = rect({ x: m.badge.l, y: m.badge.t, width: m.badge.r - m.badge.l, height: m.badge.b - m.badge.t });
    for (const c of m.content) {
      const w = c.r - c.l;
      const h = c.b - c.t;
      const ix = Math.max(2, w * 0.1);
      const iy = Math.max(2, h * 0.1);
      expect(hit(badgeRect, rect({ x: c.l + ix, y: c.t + iy, width: Math.max(0, w - 2 * ix), height: Math.max(0, h - 2 * iy) })),
        `${label}: ${m.kind} badge overlaps ${c.what} badge=${JSON.stringify(m.badge)} content=${JSON.stringify(c)}`).toBe(false);
    }
    // Same spot as the green check: compare the badge→nearest-content gap (centred
    // layouts shift the badge with text width, so an offset from the tile edge isn't stable).
    if (m.kind === 'wrong' && correct && m.gap.mode === correct.gap.mode) {
      expect(Math.abs(m.gap.d - correct.gap.d), `${label}: cross gap (${m.gap.mode}) matches check`).toBeLessThan(1.5);
    }
  }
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

// Option rows: every full-width answer option (not a multi-column tile) is a compact
// list row — number badge + content LEFT-aligned (content's left edge sits right
// after the badge, not centered) and not tall. Guard for the shared `.mn-opt-row`.
const ROW_MAX_HEIGHT = 84;   // CSS px: one text line / one hanzi+pinyin row, with padding
const ROW_CONTENT_MAX_LEFT = 64; // badge 22 + gap 12 + padding 14 + border 2, with slack
async function measureOptionRows(page, forceFill = false) {
  return page.evaluate((forceFill) => {
    const out = [];
    for (const o of document.querySelectorAll('.mn-opt[data-n]')) {
      const r = o.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) continue;
      const parent = o.parentElement.getBoundingClientRect();
      if (r.width < parent.width * 0.7 && !o.classList.contains('mn-opt-row')) continue; // multi-column tile grid, not a list row
      const range = document.createRange();
      range.selectNodeContents(o);
      const kids = [...range.getClientRects()].filter((c) => c.width > 0 && c.height > 0);
      const contentLeft = kids.length ? Math.min(...kids.map((c) => c.left)) - r.left : 0;
      // Fill: a list row spans the drill card's content width (Word-chain rows live in a
      // narrow track by design).
      let fill = null;
      const body = o.closest('.mn-drill-panel-body');
      if ((o.classList.contains('mn-opt-row') || forceFill) && body && !o.closest('.mn-chain-choices')) {
        const cs = getComputedStyle(body);
        const inner = body.getBoundingClientRect().width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
        fill = r.width / inner;
      }
      out.push({ text: o.textContent.trim().slice(0, 24), height: r.height, contentLeft, fill });
    }
    return out;
  }, forceFill);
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
    const rows = await measureOptionRows(page, d.id === 'listen-choice');
    if (MUST_HAVE_ROWS.includes(d.id)) expect(rows.length, `${d.label}: option rows were measured`).toBeGreaterThan(0);
    for (const row of rows) {
      expect(row.height, `${d.label}: option "${row.text}" is a compact row`).toBeLessThanOrEqual(ROW_MAX_HEIGHT);
      expect(row.contentLeft, `${d.label}: option "${row.text}" is left-aligned next to its badge`).toBeLessThanOrEqual(ROW_CONTENT_MAX_LEFT);
      if (row.fill != null) expect(row.fill, `${d.label}: option "${row.text}" fills the card width`).toBeGreaterThanOrEqual(0.88);
    }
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
    const badges = await measureBadges(page);
    assertBadges(badges, `${d.label} (answered)`);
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
        assertBadges(await measureBadges(page), `${d.label} (2nd card answered)`);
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

    // Wrong pick: the number key becomes a red disc with a white cross, same box as the
    // green check. Pseudo-elements have no DOM box, so compare computed geometry, and
    // assert the real in-flow siblings can't collide with it.
    test('wrong pick shows the cross badge (mirrors the check, no overlap)', async ({ page, baseURL }, testInfo) => {
      expect(new URL(baseURL).hostname).toMatch(/^(localhost|127\.0\.0\.1)$/);
      await seed(page);
      await page.goto('/app/index.html');
      await expectToday(page);
      await launchFocusedDrill(page, { skill: 'Writing', label: 'Pick the character', dismissIntro: true });
      const wrong = page.locator('.mn-opt-wrong').first();
      for (let i = 0; i < 10 && !(await wrong.isVisible().catch(() => false)); i++) {
        await page.locator('.mn-stage .mn-opt').first().click({ timeout: 3000 }).catch(() => {});
        await page.waitForTimeout(350);
        if (await wrong.isVisible().catch(() => false)) break;
        await page.getByRole('button', { name: /^Continue/ }).click({ timeout: 2000 }).catch(() => {});
        await page.waitForTimeout(400);
      }
      await expect(wrong, 'a wrong pick must be reached (not a vacuous pass)').toBeVisible({ timeout: 5000 });
      await page.waitForTimeout(450); // badge pop settles
      await page.screenshot({ path: testInfo.outputPath('wrong-badge.png') });
      const list = await measureBadges(page);
      expect(list.filter((m) => m.kind === 'wrong').length, 'a wrong keyed tile was measured').toBeGreaterThan(0);
      expect(list.filter((m) => m.kind === 'correct').length, 'the correct tile was measured too').toBeGreaterThan(0);
      assertBadges(list, 'Pick character wrong pick');
      // Same 22px disc box; wrong tiles never also carry the corner check.
      const extra = await page.evaluate(() => {
        const w = document.querySelector('.mn-opt-wrong');
        const cs = getComputedStyle(w, '::before');
        return { content: cs.content, fs: cs.fontSize, after: getComputedStyle(w, '::after').content };
      });
      expect(extra.content, 'number replaced').toBe('""');
      expect(extra.fs).toBe('0px');
      expect(['none', 'normal'], 'no corner mark on the wrong tile').toContain(extra.after);
    });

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

// ── Numbers & time keypad width ─────────────────────────────────────────────
// The answer keys must use the card's width (they were a fixed 260px column →
// super narrow keys on phones). Phones: keypad ≥ 85% of the card's content width,
// no overlap between keys, inside the card. Tablet/desktop: capped, still inside.
for (const vp of [
  { name: '360x800', width: 360, height: 800, phone: true },
  { name: '390x844', width: 390, height: 844, phone: true },
  { name: 'tablet 820x1180', width: 820, height: 1180 },
  { name: 'desktop 1440x900', width: 1440, height: 900 },
]) {
  test.describe(`numbers & time keypad @ ${vp.name}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });
    test('keypad spans the card width without overlaps', async ({ page, baseURL }, testInfo) => {
      expect(new URL(baseURL).hostname).toMatch(/^(localhost|127\.0\.0\.1)$/);
      await seed(page);
      await page.goto('/app/index.html');
      await expectToday(page);
      await launchFocusedDrill(page, { skill: 'Listening', label: 'Numbers & time' });
      const pad = page.locator('[data-numtime-keypad]');
      await expect(pad, 'keypad rendered').toBeVisible({ timeout: 8000 });
      await page.waitForTimeout(400);
      await page.screenshot({ path: testInfo.outputPath('numbers-time.png') });
      const m = await page.evaluate(() => {
        const pad = document.querySelector('[data-numtime-keypad]');
        const card = pad.closest('.mn-card-lg') || pad.parentElement;
        const cs = getComputedStyle(card);
        const cr = card.getBoundingClientRect();
        const content = {
          l: cr.left + parseFloat(cs.paddingLeft) + parseFloat(cs.borderLeftWidth),
          r: cr.right - parseFloat(cs.paddingRight) - parseFloat(cs.borderRightWidth),
        };
        const pr = pad.getBoundingClientRect();
        const keys = [...pad.querySelectorAll('button')].map((b) => { const r = b.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; });
        return { content, pad: { x: pr.x, y: pr.y, width: pr.width, height: pr.height }, keys, card: { l: cr.left, r: cr.right }, vw: document.documentElement.clientWidth };
      });
      const contentW = m.content.r - m.content.l;
      expect(m.keys.length, 'digits 0-9 + backspace present').toBeGreaterThanOrEqual(11);
      if (vp.phone) {
        expect(m.pad.width / contentW, `keypad ${m.pad.width}px of ${contentW}px card content`).toBeGreaterThanOrEqual(0.85);
        for (const k of m.keys) expect(k.width, 'each key is wide enough to tap').toBeGreaterThanOrEqual(contentW * 0.85 / 3 - 8 - 1);
      }
      expect(m.pad.x).toBeGreaterThanOrEqual(m.content.l - 0.5);
      expect(m.pad.x + m.pad.width).toBeLessThanOrEqual(m.content.r + 0.5);
      expect(m.pad.x + m.pad.width).toBeLessThanOrEqual(m.vw + 0.5);
      for (let i = 0; i < m.keys.length; i++) for (let j = i + 1; j < m.keys.length; j++) {
        expect(hit(rect(m.keys[i]), rect(m.keys[j])), `key ${i} overlaps key ${j}`).toBe(false);
      }
    });
  });
}
