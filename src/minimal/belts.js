// ============================================================
// DRILL LEVELS — a per-drill rank you earn by getting answers RIGHT
// ------------------------------------------------------------
// Each drill has its own level, from 1 to 99. The number on the tile in
// Your drills and All drills is that level. It replaces the old belt band:
// a second colour (white through black) sitting on a tile that was already
// tinted by skill, which read as decoration rather than a rank.
//
// Still counted on CORRECT answers, not on reps served. Counting raw
// repetitions would reward grinding one drill, which works against spaced
// repetition. Getting an answer right is the thing worth rewarding.
//
// The first levels arrive in a short sitting. The gaps widen after that, so
// 99 is a long commitment on one drill (a few thousand correct answers), not
// something a single week can finish. Someone who had reached the old black
// belt (400 correct) lands in the low 40s — the same work, a longer ladder.
//
// Storage is unchanged: localStorage `hanzi_belt_wins`, mirrored to the cloud
// save as `sideProgress.belts` (see progressSideStores.js). The key name stays
// so a signed-in learner keeps the correct-answer counts they already earned.
// ============================================================

const KEY = 'hanzi_belt_wins';

/** Highest level a single drill can show. */
export const DRILL_LEVEL_CAP = 99;

/**
 * Correct answers required to BE at each level.
 * Index is the level. Level 1 is 0 (an open drill you have not got right yet).
 * Index 0 is unused.
 *
 * Cost to leave level L is max(4, round(3 + 0.04 * L^1.6)). Early steps are a
 * flat 4 correct answers, then the gaps grow.
 */
export const DRILL_LEVEL_AT = (() => {
  const at = [0, 0];
  let wins = 0;
  for (let level = 1; level < DRILL_LEVEL_CAP; level += 1) {
    const cost = Math.max(4, Math.round(3 + 0.04 * Math.pow(level, 1.6)));
    wins += cost;
    at.push(wins);
  }
  return at;
})();

/**
 * Level state for a correct-answer count.
 * `progress` is 0..1 through the CURRENT level (1 at the cap).
 * `toNext` is how many more correct answers the next level takes (0 at 99).
 */
export function levelFor(wins = 0) {
  const n = Math.max(0, Math.floor(Number(wins)) || 0);
  let level = 1;
  for (let k = 2; k <= DRILL_LEVEL_CAP; k += 1) {
    if (n >= DRILL_LEVEL_AT[k]) level = k;
    else break;
  }
  const next = level < DRILL_LEVEL_CAP ? level + 1 : null;
  const floor = DRILL_LEVEL_AT[level];
  const ceil = next ? DRILL_LEVEL_AT[next] : null;
  const progress = next
    ? Math.max(0, Math.min(1, (n - floor) / (ceil - floor)))
    : 1;
  return {
    level,
    next,
    wins: n,
    progress,
    toNext: next ? Math.max(0, ceil - n) : 0,
    cap: DRILL_LEVEL_CAP,
  };
}

// In-memory mirror, same pattern as modeMix.js. Without it a browser that throws
// on localStorage (Safari private mode) would silently never accumulate a single
// win — the level would look permanently stuck at 1 rather than degrading to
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

/** All correct-answer counts, keyed by drill key (a drill's `mode`, or its `id`
 *  for the standalone surfaces that have no Study mode — Tone Gym, Sentence Bloom). */
export function getBeltWins() {
  return readAll();
}

/** Record one correct answer for a drill. Returns the level state after it, so a
 *  caller can detect a promotion by comparing `level` across the call. */
export function recordBeltWin(drillKey) {
  if (!drillKey) return null;
  const all = readAll();
  const before = levelFor(all[drillKey] || 0);
  all[drillKey] = (all[drillKey] || 0) + 1;
  writeAll(all);
  const after = levelFor(all[drillKey]);
  return { before, after, promoted: before.level !== after.level };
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
