import { describe, it, expect } from 'vitest';
import { computeSkillMastery, dueCount, weakIds } from './data.js';

// These drive Home/Progress/Library, so lock down the pure SRS-metric logic.
// Fixtures mirror the live save's per-skill SM-2 card shape.

// One SM-2 skill track.
const card = (repetitions = 0, easeFactor = 2.5, nextReview = 0) =>
  ({ interval: 0, repetitions, easeFactor, nextReview, lastSeen: 0 });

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
