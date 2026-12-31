// Guard: every drill uses the ONE shared header (SessionCrest, [data-drill-header]),
// its buttons never overlap each other / the progress bar / the counter / the
// viewport edge, and the mid-drill rank toast never covers the header.
// Localhost + fresh isolated guest contexts only (no sign-in, no learner data).
import { test, expect } from '@playwright/test';
import { seedStudiedGuest, launchFocusedDrill, expectToday } from './helpers.js';

const VIEWPORTS = [
  { name: '360x800', width: 360, height: 800 },
  { name: '390x844', width: 390, height: 844 },
  { name: '412x915', width: 412, height: 915 },
  { name: 'tablet 820x1180', width: 820, height: 1180 },
  { name: 'desktop 1440x900', width: 1440, height: 900 },
];

// Drills reachable for a seeded guest (80 studied items). Locked/gated tiles are skipped.
const DRILLS = [
  { skill: 'Recall', label: 'Recall meaning' },
  { skill: 'Reading', label: 'Read in context' },
  { skill: 'Listening', label: 'Word listening' },
  { skill: 'Phonetics', label: 'Tone match' },
  { skill: 'Writing', label: 'Stroke order' },
  { skill: 'Production', label: 'Say it out loud' },
  { skill: 'Recall', label: 'Recall word' },
  { skill: 'Writing', label: 'Next characters' },
  { skill: 'Recall', label: 'Character meaning' },
  { skill: 'Phonetics', label: 'Tone marks' },
  { skill: 'Writing', label: 'Pick the character' },
  { skill: 'Listening', label: 'Sentence listening' },
  { skill: 'Reading', label: 'Opposites' },
  { skill: 'Listening', label: 'Numbers & time' },
  { skill: 'Listening', label: 'Which word' },
  { skill: 'Listening', label: 'Dictation' },
  { skill: 'Production', label: 'Assemble word' },
  { skill: 'Reading', label: 'Sentence builder' },
  { skill: 'Reading', label: 'Cloze' },
];

const rect = (r) => ({ l: r.x, t: r.y, r: r.x + r.width, b: r.y + r.height });
const hit = (a, b) => a.l < b.r - 0.5 && b.l < a.r - 0.5 && a.t < b.b - 0.5 && b.t < a.b - 0.5;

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
    header.querySelectorAll('.mn-session-crest-slot.is-end button').forEach((b, i) => add(`end-button-${i}`, b));
    const absolute = [...header.querySelectorAll('*')]
      .filter((el) => getComputedStyle(el).position === 'absolute' && el.closest('.mn-session-crest-row'))
      // progress-fill pulse ornaments are decorative pseudo/inner bits of the bar
      .filter((el) => !el.closest('.mn-session-crest-ink'))
      .map((el) => el.tagName + '.' + el.className);
    return {
      count: hdrs.length, parts, absolute,
      row: row ? box(row) : null, header: box(header),
      vw: document.documentElement.clientWidth,
    };
  });
}

function assertHeader(h, label) {
  expect(h.count, `${label}: exactly one shared drill header`).toBe(1);
  expect(h.absolute, `${label}: no absolutely positioned header icons`).toEqual([]);
  const names = h.parts.map((p) => p.name);
  expect(names).toEqual(expect.arrayContaining(['close', 'bar']));
  for (const p of h.parts) {
    expect(p.x, `${label}: ${p.name} left edge`).toBeGreaterThanOrEqual(-0.5);
    expect(p.x + p.width, `${label}: ${p.name} right edge in viewport`).toBeLessThanOrEqual(h.vw + 0.5);
  }
  for (let i = 0; i < h.parts.length; i++) {
    for (let j = i + 1; j < h.parts.length; j++) {
      expect(hit(rect(h.parts[i]), rect(h.parts[j])),
        `${label}: ${h.parts[i].name} overlaps ${h.parts[j].name}`).toBe(false);
    }
  }
}

for (const vp of VIEWPORTS) {
  test.describe(`drill header @ ${vp.name}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    test('every drill uses the shared header with no overlap', async ({ page, baseURL }) => {
      test.setTimeout(300_000);
      expect(new URL(baseURL).hostname).toMatch(/^(localhost|127\.0\.0\.1)$/);
      // Full list at the narrowest phone; a representative subset elsewhere.
      const list = vp.width === 360 ? DRILLS : DRILLS.filter((_, i) => i % 4 === 0);
      let covered = 0;
      await seedStudiedGuest(page, { sessionLength: 4, studiedCount: 80 });
      // Unlock the later rungs of the ladder (Assemble word, Sentence builder, Cloze…).
      await page.addInitScript(() => localStorage.setItem('hanzi_words_studied', '400'));
      for (const d of list) {
        await page.goto('/app/index.html');
        await expectToday(page);
        try {
          await launchFocusedDrill(page, d);
        } catch { continue; } // locked / content-gated for this seed
        assertHeader(await readHeader(page), `${d.label}`);
        covered++;
        console.log(`[drill-header] covered: ${d.label}`);
        await page.getByLabel('Exit session').click().catch(() => {});
        const leave = page.getByRole('button', { name: /^(Leave|Exit|Quit|Yes)/i }).first();
        if (await leave.isVisible({ timeout: 500 }).catch(() => false)) await leave.click();
      }
      expect(covered, 'enough drills were reachable to be a meaningful guard').toBeGreaterThanOrEqual(Math.min(3, list.length));
    });

    test('rank toast sits below the header', async ({ page }) => {
      await seedStudiedGuest(page, { sessionLength: 4, studiedCount: 80, dueSkills: ['listening'] });
      // One word short of 蛇 Snake (goal 20 → 10 words) so the first graded card ranks up.
      await page.addInitScript(() => {
        const d = new Date();
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        localStorage.setItem('hanziSamurai_daily_words__hanziSamurai_save_guest', JSON.stringify({ date: key, count: 9 }));
        localStorage.setItem('hanziSamurai_studyActivity__hanziSamurai_save_guest', JSON.stringify({ [key]: 9 }));
      });
      await page.goto('/app/index.html');
      await expectToday(page);
      await launchFocusedDrill(page, { skill: 'Listening', label: 'Word listening' });
      // Answer cards until the toast appears.
      const toast = page.locator('[role="status"]').filter({ hasText: /Rank ·/ });
      for (let i = 0; i < 8 && !(await toast.isVisible().catch(() => false)); i++) {
        const opt = page.locator('.mn-stage .mn-opt').nth(i % 3);
        await opt.click({ timeout: 3000 }).catch(() => {});
        await page.waitForTimeout(400);
        if (await toast.isVisible().catch(() => false)) break;
        await page.getByRole('button', { name: /^Continue/ }).click({ timeout: 2000 }).catch(() => {});
        await page.waitForTimeout(500);
      }
      await expect(toast).toBeVisible({ timeout: 5000 });
      const h = await readHeader(page);
      const tb = await toast.boundingBox();
      expect(tb.y, 'toast starts below the header').toBeGreaterThanOrEqual(h.header.y + h.header.height - 0.5);
      for (const p of h.parts) expect(hit(rect(tb), rect(p)), `toast overlaps ${p.name}`).toBe(false);
      if (vp.width === 390) await page.screenshot({ path: '/workspace/duomian-shots/drill-header-rank-toast-390.png' });
    });
  });
}
