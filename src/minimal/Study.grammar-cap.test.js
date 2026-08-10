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

  it('can serve HSK rule cards directly instead of depending on particle vocabulary', () => {
    const pool = pickPool([1], {}, 20, null, false, null, 'grammar');
    expect(pool.length).toBeGreaterThan(0);
    expect(pool.length).toBeLessThanOrEqual(GRAMMAR_SESSION_CAP);
    expect(pool.every((c) => c.mode === 'grammar')).toBe(true);
    expect(pool.every((c) => c.word._grammarSynthetic === true)).toBe(true);
    expect(pool.map((c) => c.word._grammarSrsId)).toContain('hsk_svo_order');
  });

  it('collapses linked particle/preposition entries onto their HSK rule cards', () => {
    const now = Date.now();
    const srsMap = {};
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

    const pool = pickPool([1], srsMap, 20, null, false, null, 'grammar');
    const ids = pool.map((c) => c.word._grammarSrsId);
    expect(ids).toContain('hsk_yes_no_ma');
    expect(ids).not.toContain('particle_吗');
    expect(new Set(ids).size).toBe(ids.length);
  });
});
