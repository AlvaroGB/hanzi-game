// ============================================================
// DAILY ACHIEVEMENT TIERS — the ascent of forms
// ------------------------------------------------------------
// The daily goal used to be binary (hit 20 words → "Goal reached").
// This turns it into a ladder of creatures that grow in power as you
// study more: a lowly snake works its way up to a dragon.
//
//   • The day starts EMPTY — no creature. Even the first rank is earned:
//     the 蛇 snake appears at 0.5× the goal (10 cards at the default 20),
//     so one short session already counts.
//   • Reaching the goal IS the milestone — you become the 鳄鱼 alligator.
//     This is the unmistakable "goal met" moment (see `goalMet`).
//   • Beyond the goal: 熊猫 panda (1.75×) → 和尚 monk (2.75×) → 龙 dragon (4×).
//     Calibrated so a serious day (2×20 cards) can reach Panda and a power day
//     can reach Dragon — not a 140-card grind nobody finishes (see docs/PACING.md).
//
// Ranks count CARDS graded today (fast). Drill unlocks count MEANINGS studied
// (slow). Do not unify the meters.
//
// Thresholds are multiples of the user's chosen word goal, so the ladder
// stays meaningful whether their goal is 5 or 100.
// ============================================================

/**
 * Each tier: a multiplier of the daily word goal at which it unlocks.
 *  - 蛇 (snake) is the entry rank — 0.5× the goal.
 *  - 鳄鱼 (alligator) IS the daily goal — the clear "you did it".
 *  - everything above is the "above and beyond" ascent toward the dragon.
 * `color` references a --mn-rank-* token in tokens.css so light/dark both look right
 * and Progress / Home / celebration stay on one palette (never skill accents or hex).
 */
export const DAILY_TIERS = [
  { id: 'snake',     hanzi: '蛇',   pinyin: 'shé',      en: 'Snake',     mult: 0.5,  color: 'var(--mn-rank-snake)' },
  { id: 'alligator', hanzi: '鳄鱼', pinyin: 'èyú',      en: 'Alligator', mult: 1,    color: 'var(--mn-rank-dragon)' },
  { id: 'panda',     hanzi: '熊猫', pinyin: 'xióngmāo', en: 'Panda',     mult: 1.75, color: 'var(--mn-rank-monk)' },
  { id: 'monk',      hanzi: '和尚', pinyin: 'héshàng',  en: 'Monk',      mult: 2.75, color: 'var(--mn-rank-panda)' },
  { id: 'dragon',    hanzi: '龙',   pinyin: 'lóng',     en: 'Dragon',    mult: 4,    color: 'var(--mn-rank-alligator)' },
];

/** The tier whose threshold is the daily goal itself (the milestone). */
export const GOAL_TIER = DAILY_TIERS.find(t => t.mult === 1);

/** The entry rank — the first creature earned each day (蛇 snake). */
export const FIRST_TIER = DAILY_TIERS[0];

/** Normalize goal for rank math (never collapse the ladder). */
export function safeDailyGoal(goal) {
  const n = Number(goal);
  // Floor at 5 — matches Settings min, and keeps 0.5× / 4× steps distinct.
  if (Number.isFinite(n) && n > 0) return Math.max(5, n);
  return 20;
}

/** Word count at which a tier unlocks for a given goal (≥ 1). */
export const tierThreshold = (tier, goal) =>
  Math.max(1, Math.ceil(safeDailyGoal(goal) * tier.mult));

/**
 * Strictly increasing thresholds for the full ladder.
 * Small goals used to collapse several mults onto the same ceil() value, so one
 * card could skip multiple ranks (or even land on 龙 after a handful of cards).
 */
export function ladderThresholds(goal = 20) {
  const safeGoal = safeDailyGoal(goal);
  let prev = 0;
  return DAILY_TIERS.map((t) => {
    let th = Math.max(1, Math.ceil(safeGoal * t.mult));
    if (th <= prev) th = prev + 1;
    prev = th;
    return th;
  });
}

/**
 * Resolve today's rank from words studied + the daily goal.
 * Returns:
 *  - current:      the achieved tier object, or null if nothing studied yet
 *  - index:        index of current in DAILY_TIERS (-1 if not started)
 *  - next:         the next tier to chase, or null at the apex (龙)
 *  - atApex:       true once 龙 (Dragon) is reached
 *  - goalMet:      true once 鳄鱼 (the daily goal) is cleared
 *  - prevThreshold/nextThreshold: word counts bracketing the ring
 *  - ringValue:    0..1 progress from current rank toward the next
 *  - toNext:       words remaining to the next rank (0 at apex)
 */
export function getDailyTier(count = 0, goal = 20) {
  const safeGoal = safeDailyGoal(goal);
  const thresholds = ladderThresholds(safeGoal);
  const n = Math.max(0, Number(count) || 0);

  let index = -1;
  for (let i = 0; i < DAILY_TIERS.length; i++) {
    if (n >= thresholds[i]) index = i;
  }

  const current = index >= 0 ? DAILY_TIERS[index] : null;
  const next = index + 1 < DAILY_TIERS.length ? DAILY_TIERS[index + 1] : null;
  const atApex = index === DAILY_TIERS.length - 1;

  const prevThreshold = index >= 0 ? thresholds[index] : 0;
  const nextThreshold = next ? thresholds[index + 1] : prevThreshold;

  const span = nextThreshold - prevThreshold;
  const ringValue = atApex
    ? 1
    : span > 0
      ? Math.max(0, Math.min(1, (n - prevThreshold) / span))
      : 0;

  return {
    current,
    index,
    next,
    atApex,
    goalMet: n >= safeGoal,
    prevThreshold,
    nextThreshold,
    ringValue,
    toNext: next ? Math.max(0, nextThreshold - n) : 0,
  };
}
