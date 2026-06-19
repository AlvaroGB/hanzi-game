#!/usr/bin/env node
// ─────────────────────────────────────────────────────────────────────────────
// Recompute the drill-unlock ladder in src/minimal/drills.js.
//
// See .claude/skills/drill-unlock-ladder/SKILL.md for the full rationale. In
// short, this normalises every non-baseline drill's `unlockAt` onto a quadratic,
// DECELERATING curve from the first reward up to exactly LAST_UNLOCK (the last
// drill), so unlocks come thick-and-fast early then space out. Milestones are
// measured in DISTINCT STUDIED WORDS (see data.js getItemsStudied). Baselines
// (`unlockAt: 0`, at least one per skill) are left untouched.
//
// VALUE ORDER is the current `unlockAt` order: the drill with the smallest
// non-zero unlockAt is the most valuable / earliest. To add or re-rank a drill,
// give it an INTERIM unlockAt that places it where you want in that order (e.g.
// 1 to make it first, or between two neighbours), then run this script — it
// re-spaces the whole ladder onto the clean curve and pins the last to LAST_UNLOCK.
//
// Usage:
//   node scripts/compute-drill-ladder.mjs           # preview the new ladder
//   node scripts/compute-drill-ladder.mjs --write    # rewrite drills.js in place
// Exits non-zero if an invariant is violated (no baseline for a skill, last
// drill not at LAST_UNLOCK, cadence not decelerating) — so it doubles as a CI check.
// ─────────────────────────────────────────────────────────────────────────────

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const LAST_UNLOCK = 500;             // the final drill unlocks here — 100% available at 500 distinct studied words (~one HSK-1's worth)
const SKILL_KEYS = ['recall', 'reading', 'listening', 'production', 'phonetics', 'writing'];
const ROUND_TO = 5;                  // round milestones to friendly multiples

const here = path.dirname(fileURLToPath(import.meta.url));
const drillsPath = path.join(here, '../src/minimal/drills.js');
const { DRILLS } = await import(pathToFileURL(drillsPath).href);

// Quadratic ladder: the k-th of N rewards lands at ≈ LAST·(k/N)². Gaps grow with
// k → decelerating cadence (the opposite of exponential). Last is pinned to
// LAST_UNLOCK; collisions after rounding are nudged up to stay strictly rising.
function ladder(n) {
  const out = [];
  let prev = 0;
  for (let k = 1; k <= n; k++) {
    let v = k === n ? LAST_UNLOCK : Math.round((LAST_UNLOCK * (k / n) ** 2) / ROUND_TO) * ROUND_TO;
    if (v <= prev) v = prev + ROUND_TO;
    out.push(v);
    prev = v;
  }
  return out;
}

const baselines = DRILLS.filter(d => d.unlockAt === 0);
// Value order = ascending current unlockAt (ties broken by registry order).
const ranked = DRILLS
  .filter(d => d.unlockAt > 0)
  .sort((a, b) => a.unlockAt - b.unlockAt || DRILLS.indexOf(a) - DRILLS.indexOf(b));
const milestones = ladder(ranked.length);
const plan = ranked.map((d, i) => ({ id: d.id, from: d.unlockAt, to: milestones[i], status: d.status }));

// ── Validate invariants ──────────────────────────────────────────────────────
const problems = [];
for (const key of SKILL_KEYS) {
  const hasBaseline = baselines.some(d => d.skills.includes(key) && d.status === 'live');
  if (!hasBaseline) problems.push(`No live unlockAt:0 baseline drill for skill "${key}".`);
}
if (milestones.length && milestones[milestones.length - 1] !== LAST_UNLOCK) {
  problems.push(`Last drill unlocks at ${milestones.at(-1)}, expected ${LAST_UNLOCK}.`);
}
const gaps = milestones.slice(1).map((m, i) => m - milestones[i]);
for (let i = 1; i < gaps.length; i++) {
  if (gaps[i] < gaps[i - 1]) problems.push(`Cadence not decelerating: gap ${gaps[i]} follows ${gaps[i - 1]}.`);
}

// ── Report ───────────────────────────────────────────────────────────────────
console.log(`\nBaselines (unlockAt 0, untouched): ${baselines.map(d => d.id).join(', ')}\n`);
console.log('Non-baseline ladder (value order → milestone):');
for (const p of plan) {
  const arrow = p.from === p.to ? ' ' : '→';
  console.log(`  ${String(p.to).padStart(4)}  ${p.id}${p.status === 'soon' ? ' (soon)' : ''}` +
    (p.from === p.to ? '' : `   (was ${p.from})`));
}
console.log(`\nGaps: ${gaps.join(', ')}`);
console.log(`Total drills: ${DRILLS.length} · all unlocked by ${LAST_UNLOCK}: ${milestones.every(m => m <= LAST_UNLOCK)}`);

if (problems.length) {
  console.error('\n✗ Invariant violations:\n' + problems.map(p => '  - ' + p).join('\n'));
  process.exit(1);
}
console.log(`\n✓ All invariants hold (baseline per skill · last at ${LAST_UNLOCK} · decelerating cadence).`);

// ── Optional rewrite ─────────────────────────────────────────────────────────
if (process.argv.includes('--write')) {
  let src = readFileSync(drillsPath, 'utf8');
  for (const p of plan) {
    if (p.from === p.to) continue;
    // Replace `unlockAt: <n>` within the object whose `id: '<id>'` matches.
    const re = new RegExp(`(id: '${p.id}',[\\s\\S]*?unlockAt: )\\d+`);
    if (!re.test(src)) { console.error(`✗ Could not locate drill "${p.id}" in drills.js`); process.exit(1); }
    src = src.replace(re, `$1${p.to}`);
  }
  writeFileSync(drillsPath, src);
  console.log('\n✎ Wrote new unlockAt values into src/minimal/drills.js — re-run tests:  npx vitest run src/minimal/drills.test.js');
}
