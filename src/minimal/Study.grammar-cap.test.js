// Regression guard: a grammar-focused session must stay short (GRAMMAR_SESSION_CAP)
// regardless of the learner's Settings session length. Chinese has a small, closed
// set of particle/prep/HSK grammar patterns, and holding a rule in mind while judging
// a sentence is a heavier cognitive load per card than plain recall — padding a
// grammar drill out to a full 12/20-card Smart Mix session buries the handful of
// patterns that are actually due under many that aren't.
import { describe, expect, it } from 'vitest';

import { pickPool } from './Study.jsx';
import { GRAMMAR_SESSION_CAP, focusedGrammarStudyCards } from './grammarTruth.js';
// `../hsk-vocabulary.json` is a frozen one-time TSV import snapshot (see
// scripts/convert-hsk-vocab.mjs); Study.jsx's own pickPool reads live vocab
// from constants/vocabData.js. Building srsMap from the stale snapshot while
// pickPool cross-references the live set is exactly the kind of split that
// makes a grammar-rule/particle linkage silently fail to collapse.
import { ensureHskLevels, ALL_VOCAB } from '../constants/vocabData.js';

await ensureHskLevels([1, 2, 3]);
const vocabAll = ALL_VOCAB;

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
    const teach = pool.filter((c) => c.mode === 'grammar');
    const quiz = pool.filter((c) => c.mode === 'grammar-apply');
    expect(teach.length).toBeLessThanOrEqual(GRAMMAR_SESSION_CAP);
    expect(quiz.length).toBeGreaterThan(0);
    expect(quiz.length).toBeLessThanOrEqual(3);
    expect(pool[pool.length - 1].mode).toBe('grammar-apply');
  });

  it('can serve HSK rule cards directly instead of depending on particle vocabulary', () => {
    const pool = pickPool([1], {}, 20, null, false, null, 'grammar');
    expect(pool.length).toBeGreaterThan(0);
    const teach = pool.filter((c) => c.mode === 'grammar');
    expect(teach.length).toBeLessThanOrEqual(GRAMMAR_SESSION_CAP);
    expect(teach.every((c) => c.word._grammarSynthetic === true)).toBe(true);
    expect(pool.map((c) => c.word._grammarSrsId)).toContain('hsk_svo_order');
  });

  // Deliberately bypasses pickPool's grammar branch, which hard-caps at
  // GRAMMAR_SESSION_CAP (test above) and then ranks the survivors by
  // due-ness, then by wordsRequired ascending. HSK 1 now has several
  // zero/low-threshold rules (svo_order, shi_identity, hen_adjective, …)
  // that legitimately out-rank 吗's yes_no_ma (wordsRequired: 28) for a
  // 6-card cap once every rule is simultaneously "never seen" — that's the
  // cap/ranking behaviour test 1 already covers, not what THIS test checks.
  // Collapsing is a property of the rule INDEX (buildGrammarIndex skips a
  // particle entry once it has a `ruleId` link — see grammarTruth.js), so
  // call focusedGrammarStudyCards directly with a generous limit to observe
  // it without the cap silently discarding the very card being asserted on.
  it('collapses linked particle/preposition entries onto their HSK rule cards', () => {
    const pool = focusedGrammarStudyCards(9999, [1], 50);
    const ids = pool.map((c) => c._grammarSrsId);
    expect(ids).toContain('hsk_yes_no_ma');
    expect(ids).not.toContain('particle_吗');
    expect(new Set(ids).size).toBe(ids.length);
  });
});
