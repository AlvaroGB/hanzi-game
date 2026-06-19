// ============================================================
// DAILY ACHIEVEMENT TIERS — the ascent of forms
// ------------------------------------------------------------
// The daily goal used to be binary (hit 20 words → "Goal reached").
// This turns it into a ladder of creatures that grow in power as you
// study more: a lowly snake works its way up to a dragon.
//
//   • Below the goal you're a 蛇 snake, just getting moving.
//   • Reaching the goal IS the milestone — you become the 鳄鱼 alligator.
//     This is the unmistakable "goal met" moment (see `goalMet`).
//   • Beyond the goal you keep ascending: 熊猫 panda (2×) → 和尚 monk (3.5×)
//     → 龙 dragon (6×). Each rank is roughly twice as far as the last, and
//     the final two (monk, dragon) sit a notch further still.
//
// Thresholds are multiples of the user's chosen word goal, so the ladder
// stays meaningful whether their goal is 5 or 100.
// ============================================================

/**
 * Each tier: a multiplier of the daily word goal at which it unlocks.
 *  - 蛇 (snake) unlocks at the first word — goal not yet met.
 *  - 鳄鱼 (alligator) IS the daily goal — the clear "you did it".
 *  - everything above is the "above and beyond" ascent toward the dragon.
 * `color` references a token in tokens.css (or a literal) so light/dark both look right.
 */
export const DAILY_TIERS = [
  { id: 'snake',     hanzi: '蛇',   pinyin: 'shé',      en: 'Snake',     mult: 0,   color: '#6b9e4e' },
  { id: 'alligator', hanzi: '鳄鱼', pinyin: 'èyú',      en: 'Alligator', mult: 1,   color: 'var(--mn-success)' },
  { id: 'panda',     hanzi: '熊猫', pinyin: 'xióngmāo', en: 'Panda',     mult: 2,   color: 'var(--mn-tint)' },
  { id: 'monk',      hanzi: '和尚', pinyin: 'héshàng',  en: 'Monk',      mult: 3.5, color: 'var(--mn-skill-recall)' },
  { id: 'dragon',    hanzi: '龙',   pinyin: 'lóng',     en: 'Dragon',    mult: 6,   color: 'var(--mn-gold)' },
];

/** The tier whose threshold is the daily goal itself (the milestone). */
export const GOAL_TIER = DAILY_TIERS.find(t => t.mult === 1);

/** Word count at which a tier unlocks for a given goal. 蛇 always = 1. */
export const tierThreshold = (tier, goal) =>
  Math.max(1, Math.ceil(goal * tier.mult));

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
  const safeGoal = goal > 0 ? goal : 20;
  const thresholds = DAILY_TIERS.map(t => tierThreshold(t, safeGoal));

  let index = -1;
  for (let i = 0; i < DAILY_TIERS.length; i++) {
    if (count >= thresholds[i]) index = i;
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
      ? Math.max(0, Math.min(1, (count - prevThreshold) / span))
      : 0;

  return {
    current,
    index,
    next,
    atApex,
    goalMet: count >= safeGoal,
    prevThreshold,
    nextThreshold,
    ringValue,
    toNext: next ? Math.max(0, nextThreshold - count) : 0,
  };
}
