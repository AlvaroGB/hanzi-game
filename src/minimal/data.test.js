import { describe, it, expect } from 'vitest';
import { computeSkillMastery, dueCount, weakIds, drillSkillPrefs } from './data.js';

// These drive Home/Progress/Library, so lock down the pure SRS-metric logic.
// Fixtures mirror the live save's per-skill SM-2 card shape.

// One SM-2 skill track.
const card = (repetitions = 0, easeFactor = 2.5, nextReview = 0, interval = 0) =>
  ({ interval, repetitions, easeFactor, nextReview, lastSeen: 0 });

// A full multi-skill entry (all six tracks present), with per-skill overrides.
const entry = (over = {}) => ({
  recall: card(), reading: card(), listening: card(),
  production: card(), phonetics: card(), writing: card(),
  ...over,
});

describe('computeSkillMastery', () => {
  it('counts a skill as studied at reps>0 and mastered at reps>=7 (MASTERY_TARGET)', () => {
    const srsMap = {
      a: entry({ recall: card(1) }),  // studied, not yet mastered
      b: entry({ recall: card(7) }),  // studied + mastered (boundary)
      c: entry({ recall: card(0) }),  // introduced but untouched
    };
    const m = computeSkillMastery(srsMap);
    expect(m.recall).toEqual({ studied: 2, mastered: 1 });
    // a skill nobody practiced stays at zero
    expect(m.reading).toEqual({ studied: 0, mastered: 0 });
  });

  it('is safe on empty and null maps', () => {
    expect(computeSkillMastery({}).recall).toEqual({ studied: 0, mastered: 0 });
    expect(computeSkillMastery(null).recall).toEqual({ studied: 0, mastered: 0 });
  });
});

describe('dueCount', () => {
  const now = 1_000_000;

  it('counts only reviewed skills whose nextReview has passed', () => {
    const srsMap = {
      duePast:  entry({ recall: card(1, 2.5, now - 1) }),     // reviewed + overdue → due
      future:   entry({ reading: card(2, 2.5, now + 1000) }), // reviewed but not yet due
      brandNew: entry({ recall: card(0, 2.5, now - 1) }),     // reps 0 → a new card isn't "due"
    };
    expect(dueCount(srsMap, now)).toBe(1);
  });

  it('counts each word at most once even when several skills are due', () => {
    const srsMap = {
      a: entry({ recall: card(1, 2.5, now - 1), reading: card(1, 2.5, now - 1) }),
    };
    expect(dueCount(srsMap, now)).toBe(1);
  });

  it('returns 0 for an empty or null map', () => {
    expect(dueCount({}, now)).toBe(0);
    expect(dueCount(null, now)).toBe(0);
  });
});

describe('weakIds', () => {
  it('flags words with a repeatedly-failed skill (easeFactor<1.5 && reps>2)', () => {
    const srsMap = {
      weak:    entry({ production: card(3, 1.3) }), // low ease, enough reps → struggling
      healthy: entry({ recall: card(5, 2.5) }),     // strong ease → fine
      newish:  entry({ recall: card(1, 1.3) }),     // low ease but reps<=2 → not yet weak
    };
    expect(weakIds(srsMap)).toEqual(['weak']);
  });

  it('returns [] for an empty or null map', () => {
    expect(weakIds({})).toEqual([]);
    expect(weakIds(null)).toEqual([]);
  });
});

describe('drillSkillPrefs', () => {
  const now = 1_000_000;

  it('drills a word on the skill that is actually due, not recall', () => {
    // Only listening is due — the session must surface listening so its review
    // debt clears, never default to recall.
    const e = entry({ listening: card(2, 2.5, now - 86_400_000) });
    expect(drillSkillPrefs(e, now)[0]).toBe('listening');
  });

  it('orders multiple due skills by most-overdue first', () => {
    const e = entry({
      recall:    card(2, 2.5, now - 1 * 86_400_000), // 1 day overdue
      listening: card(2, 2.5, now - 5 * 86_400_000), // 5 days overdue → first
      reading:   card(2, 2.5, now - 3 * 86_400_000), // 3 days overdue
    });
    expect(drillSkillPrefs(e, now).slice(0, 3)).toEqual(['listening', 'reading', 'recall']);
  });

  it('breaks an exact overdue tie by weakest ease, then by demand rank', () => {
    const e = entry({
      reading:    card(2, 2.5, now - 86_400_000),  // same overdue, healthiest ease
      listening:  card(2, 1.4, now - 86_400_000),  // weakest ease → first
      production: card(2, 2.5, now - 86_400_000),  // tie on ease w/ reading, more demanding → before reading
    });
    expect(drillSkillPrefs(e, now).slice(0, 3)).toEqual(['listening', 'production', 'reading']);
  });

  it('falls back to non-due studied skills (weakest first), then recall', () => {
    // Nothing is due; prefer the weakest studied skill (shortest interval),
    // with recall always present as the final option.
    const e = entry({
      reading:   card(3, 2.5, now + 86_400_000, 10), // studied, not due, long interval
      listening: card(3, 2.5, now + 86_400_000, 2),  // studied, not due, shortest interval → first
    });
    const prefs = drillSkillPrefs(e, now);
    expect(prefs[0]).toBe('listening');
    expect(prefs[1]).toBe('reading');
    expect(prefs).toContain('recall');
  });

  it('defaults a brand-new / empty entry to recall only', () => {
    expect(drillSkillPrefs(entry(), now)).toEqual(['recall']);
    expect(drillSkillPrefs(null, now)).toEqual(['recall']);
  });
});
