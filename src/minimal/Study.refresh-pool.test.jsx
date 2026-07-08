/* @vitest-environment jsdom */
// Regression guard for the "To refresh shows a count but the session is empty" bug.
//
// Home's "To refresh" row counts forgotten words (isWordForgotten: everStudied &&
// !mastered && !isStudied — i.e. EVERY skill track has lapsed back to repetitions 0).
// Tapping it opens Study with refreshOnly=true. The old pickPool routed the forgotten
// pool through the standard 70/30 due/fresh blend, which STRUCTURALLY excludes lapsed
// words: dueScore only counts tracks with reps>0 (so a forgotten word scores null and
// is dropped from the "studied & due" list), and a forgotten word HAS an srsMap entry
// (so it's dropped from "fresh" too). The result was always an empty session despite a
// positive count. The refreshOnly branch must take the forgotten pool directly.
//
// These tests exercise pickPool() straight, with a synthetic srsMap that marks real
// HSK-1 words as forgotten. They FAIL against the pre-fix code (empty pool) and PASS
// after it.
import { describe, expect, it } from 'vitest';

import { pickPool } from './Study.jsx';
import { forgottenIds } from './data.js';
import vocabAll from '../hsk-vocabulary.json';

const hsk1 = vocabAll.filter((v) => v.hsk === 1);

// A "forgotten" card: ever learned (everCorrect), not mastered, and every track
// lapsed to repetitions 0 — exactly what isWordForgotten recognises.
function forgottenCard() {
  return {
    introduced: true,
    everCorrect: true,
    recall: { repetitions: 0, interval: 0, easeFactor: 2.5, nextReview: 0 },
  };
}

function makeForgottenSrsMap(n) {
  const srsMap = {};
  for (const w of hsk1.slice(0, n)) srsMap[w.id] = forgottenCard();
  return srsMap;
}

describe('pickPool refreshOnly', () => {
  it('builds a non-empty session from forgotten words (the bug: it was always empty)', () => {
    const srsMap = makeForgottenSrsMap(8);
    // Sanity: the "To refresh" count Home shows is positive.
    expect(forgottenIds(srsMap).length).toBe(8);

    const pool = pickPool([1], srsMap, 12, null, false, null, null, /* refreshOnly */ true);
    expect(pool.length).toBeGreaterThan(0);
  });

  it('returns min(N, sessionLength) cards, all drawn from the forgotten set', () => {
    const N = 20;
    const count = 12;
    const srsMap = makeForgottenSrsMap(N);
    const forgotten = new Set(forgottenIds(srsMap));

    const pool = pickPool([1], srsMap, count, null, false, null, null, true);
    expect(pool.length).toBe(Math.min(N, count));
    // Every card is a forgotten word — refresh never pulls in fresh/unstudied vocab.
    for (const card of pool) {
      expect(forgotten.has(card.word.id)).toBe(true);
    }
  });

  it('when N < sessionLength, serves exactly the N forgotten words', () => {
    const N = 5;
    const srsMap = makeForgottenSrsMap(N);
    const forgotten = new Set(forgottenIds(srsMap));

    const pool = pickPool([1], srsMap, 12, null, false, null, null, true);
    expect(pool.length).toBe(N);
    expect(new Set(pool.map((c) => c.word.id))).toEqual(forgotten);
  });

  it('every forgotten card renders at least a recall mode (all tracks at reps 0)', () => {
    const srsMap = makeForgottenSrsMap(6);
    const pool = pickPool([1], srsMap, 12, null, false, null, null, true);
    expect(pool.length).toBeGreaterThan(0);
    for (const card of pool) expect(card.mode).toBeTruthy();
  });
});
