// ============================================================
// DRILL BELTS — a per-drill rank you earn by getting answers RIGHT
// ------------------------------------------------------------
// Each drill carries a martial-arts belt that climbs as you work it:
// white → yellow → orange → green → blue → brown → black. On-theme for
// Hanzi Samurai, and it turns the drill grid from a menu into a set of
// things you are visibly levelling up.
//
// Deliberately counted on CORRECT answers, not on reps served. Counting
// raw repetitions would reward grinding one drill, which works against
// the whole point of spaced repetition — the app's thesis is "review
// when it's due", and a belt that pays out for volume quietly argues the
// opposite. Getting an answer right is the thing worth rewarding.
//
// Thresholds widen as you climb, so the first two belts arrive quickly
// (the motivating part) and black is a genuine commitment.
//
// Storage is localStorage for instant reads, and the win map also rides the
// cloud save as `sideProgress.belts` (see progressSideStores.js) so a signed-in
// learner keeps belt ranks across devices.
// ============================================================

const KEY = 'hanzi_belt_wins';

/** Ladder, lowest first. `at` = correct answers needed to reach this belt. */
export const BELTS = [
  { id: 'white',  label: 'White',  at: 0,   color: '#D8D2C4' },
  { id: 'yellow', label: 'Yellow', at: 10,  color: '#E8B923' },
  { id: 'orange', label: 'Orange', at: 25,  color: '#DE7C28' },
  { id: 'green',  label: 'Green',  at: 50,  color: '#4A9E5C' },
  { id: 'blue',   label: 'Blue',   at: 100, color: '#3B7DD8' },
  { id: 'brown',  label: 'Brown',  at: 200, color: '#8A5A2B' },
  { id: 'black',  label: 'Black',  at: 400, color: '#3A342E' },
];

/**
 * Belt state for a win count.
 * Returns the current belt, the next one (null at black), and `progress`
 * 0..1 through the CURRENT band — so a tile can show both which belt you
 * hold and how far you are into earning the next.
 */
export function beltFor(wins = 0) {
  const n = Math.max(0, Math.floor(wins) || 0);
  let i = 0;
  for (let k = 0; k < BELTS.length; k += 1) if (n >= BELTS[k].at) i = k;
  const belt = BELTS[i];
  const next = BELTS[i + 1] || null;
  const progress = next
    ? Math.max(0, Math.min(1, (n - belt.at) / (next.at - belt.at)))
    : 1;
  return { belt, next, wins: n, progress, toNext: next ? Math.max(0, next.at - n) : 0 };
}

// In-memory mirror, same pattern as modeMix.js. Without it a browser that throws
// on localStorage (Safari private mode) would silently never accumulate a single
// win — the belt would look permanently stuck at white rather than degrading to
// "persists for this session".
let memoryWins = null;

function readAll() {
  if (memoryWins) return { ...memoryWins };
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    const clean = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    memoryWins = { ...clean };
    return { ...clean };
  } catch {
    return {};
  }
}

function writeAll(all) {
  memoryWins = { ...all };
  try { localStorage.setItem(KEY, JSON.stringify(all)); } catch { /* private mode — memory still holds it */ }
}

/** All win counts, keyed by drill key (a drill's `mode`, or its `id` for the
 *  standalone surfaces that have no Study mode — Tone Gym, Sentence Bloom). */
export function getBeltWins() {
  return readAll();
}

/** Record one correct answer for a drill. Returns the belt state after it, so a
 *  caller can detect a promotion by comparing belt ids across the call. */
export function recordBeltWin(drillKey) {
  if (!drillKey) return null;
  const all = readAll();
  const before = beltFor(all[drillKey] || 0);
  all[drillKey] = (all[drillKey] || 0) + 1;
  writeAll(all);
  const after = beltFor(all[drillKey]);
  return { before: before.belt, after: after.belt, promoted: before.belt.id !== after.belt.id };
}

/** Drop the in-memory mirror so the next read reloads localStorage (cloud hydrate). */
export function invalidateBeltWinsCache() {
  memoryWins = null;
}

/** Test helper. */
export function clearBeltWins() {
  memoryWins = null;
  try { localStorage.removeItem(KEY); } catch { /* */ }
}
