// Regression guard: a grammar-focused session must stay short (GRAMMAR_SESSION_CAP)
// regardless of the learner's Settings session length. Chinese has a small, closed
// set of particle/prep/HSK grammar patterns, and holding a rule in mind while judging
// a sentence is a heavier cognitive load per card than plain recall — padding a
// grammar drill out to a full 12/20-card Smart Mix session buries the handful of
// patterns that are actually due under many that aren't.
import { describe, expect, it } from 'vitest';

import { pickPool } from './Study.jsx';
import { GRAMMAR_SESSION_CAP } from './grammarTruth.js';
import vocabAll from '../hsk-vocabulary.json';

describe('pickPool — grammar-focused sessions stay capped short', () => {
  it('never exceeds GRAMMAR_SESSION_CAP even when the requested count is larger', () => {
    const now = Date.now();
    const srsMap = {};
    // Mark every HSK 1–3 word as introduced + studied so eligibility (and the
    // grammar-render gate) is never the bottleneck — the cap should be.
    for (const v of vocabAll) {
      srsMap[v.id] = {
        introduced: true,
        everCorrect: true,
        lastSeen: now - 86400000,
        recall: {
          repetitions: 3, interval: 3, easeFactor: 2.5,
          nextReview: now - 3600000, lastSeen: now - 86400000,
        },
      };
    }

    const pool = pickPool([1, 2, 3], srsMap, 20, null, false, null, 'grammar');

    expect(pool.length).toBeGreaterThan(0);
    expect(pool.length).toBeLessThanOrEqual(GRAMMAR_SESSION_CAP);
    expect(pool.every((c) => c.mode === 'grammar')).toBe(true);
  });

  it('still shrinks below the cap when fewer eligible grammar words exist', () => {
    // Only one particle word (的) is eligible — the pool can never exceed that,
    // cap or no cap.
    const now = Date.now();
    const de = vocabAll.find((v) => v.hanzi === '的');
    const srsMap = de ? {
      [de.id]: {
        introduced: true,
        everCorrect: true,
        lastSeen: now - 86400000,
        recall: {
          repetitions: 3, interval: 3, easeFactor: 2.5,
          nextReview: now - 3600000, lastSeen: now - 86400000,
        },
      },
    } : {};

    const pool = pickPool([1, 2, 3], srsMap, 20, null, false, null, 'grammar');
    expect(pool.length).toBeLessThanOrEqual(1);
  });
});
