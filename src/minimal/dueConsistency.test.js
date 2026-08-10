// Regression: the "due" number on screen must mean the same thing as the "due"
// the session builder acts on.
//
// The UI counters inlined their own due test that additionally required
// `nextReview` to be truthy, while srs.js's isSkillDue treats a studied track
// with nextReview===0 as due. So a card with repetitions>0 and nextReview===0
// was served as a review while Home and the drill picker both showed "0 due".
// That state is reachable via healSrsCard (NaN/negative nextReview → 0, reps
// untouched) and via toMultiEntry upgrading a legacy flat card.

import { describe, it, expect } from 'vitest';
import { dueCount, dueBySkill, dueTomorrowCount } from './data.js';
import { isSkillCardDue, healSrsIntervals, newMultiSrsEntry } from '../utils/srs.js';
import { ALL_VOCAB } from '../constants/vocabData.js';

const inScopeId = ALL_VOCAB.find((v) => v.hsk >= 1 && v.hsk <= 3).id;

const entryWith = (skill, card) => {
  const e = newMultiSrsEntry();
  e[skill] = { ...e[skill], ...card };
  e.everCorrect = true;
  return e;
};

describe('due semantics are shared between the counters and the session builder', () => {
  it('a studied track with no scheduled date reads as due', () => {
    expect(isSkillCardDue({ repetitions: 2, nextReview: 0 })).toBe(true);
  });

  it('a never-graded track is never due, however stale', () => {
    expect(isSkillCardDue({ repetitions: 0, nextReview: 0 })).toBe(false);
    expect(isSkillCardDue({ repetitions: 0, nextReview: 1 })).toBe(false);
  });

  it('a future review is not due', () => {
    expect(isSkillCardDue({ repetitions: 2, nextReview: Date.now() + 86400000 })).toBe(false);
  });

  it('dueCount / dueBySkill see the unscheduled-but-studied card', () => {
    const srsMap = { [inScopeId]: entryWith('recall', { repetitions: 2, nextReview: 0 }) };
    expect(dueCount(srsMap)).toBe(1);
    expect(dueBySkill(srsMap).recall).toBe(1);
  });

  it('an unscheduled card counts as due today, not forecast for tomorrow', () => {
    const srsMap = { [inScopeId]: entryWith('recall', { repetitions: 2, nextReview: 0 }) };
    expect(dueTomorrowCount(srsMap)).toBe(0);
  });

  it('tomorrow\'s forecast still works for a genuinely future card', () => {
    const now = Date.now();
    const d = new Date(now);
    const tomorrowNoon = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 12).getTime();
    const srsMap = {
      [inScopeId]: entryWith('recall', { repetitions: 2, nextReview: tomorrowNoon }),
    };
    expect(dueCount(srsMap, now)).toBe(0);
    expect(dueTomorrowCount(srsMap, now)).toBe(1);
  });

  it('a card healed from a corrupt nextReview stays visible to the counters', () => {
    const srsMap = { [inScopeId]: entryWith('recall', { repetitions: 3, interval: 5, nextReview: NaN }) };
    healSrsIntervals(srsMap);
    // healSrsCard zeroed the corrupt date but kept the reps — still real debt.
    expect(srsMap[inScopeId].recall.nextReview).toBe(0);
    expect(dueCount(srsMap)).toBe(1);
  });
});
