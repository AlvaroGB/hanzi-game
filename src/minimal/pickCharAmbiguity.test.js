import { describe, expect, it } from 'vitest';
import { isAmbiguousCharPickFoil, pickCharDistractors } from './Study.jsx';
import { VOCAB_BY_ID } from '../constants/vocabData.js';

describe('isAmbiguousCharPickFoil', () => {
  it('flags 学 vs 学习 (learn / study + component overlap)', () => {
    const xue = VOCAB_BY_ID['学'];
    const xuexi = VOCAB_BY_ID['学习_study_v'];
    expect(xue).toBeTruthy();
    expect(xuexi).toBeTruthy();
    expect(isAmbiguousCharPickFoil(xue, xuexi)).toBe(true);
    expect(isAmbiguousCharPickFoil(xuexi, xue)).toBe(true);
  });

  it('does not flag unrelated same-length verbs', () => {
    const xue = VOCAB_BY_ID['学'];
    const chi = VOCAB_BY_ID['吃'];
    expect(xue && chi).toBeTruthy();
    expect(isAmbiguousCharPickFoil(xue, chi)).toBe(false);
  });
});

describe('pickCharDistractors', () => {
  it('never returns 学习 as a foil for 学', () => {
    const xue = VOCAB_BY_ID['学'];
    // Run a few times — foils are shuffled
    for (let t = 0; t < 12; t++) {
      const foils = pickCharDistractors(xue);
      expect(foils).toBeTruthy();
      expect(foils.some((v) => v.hanzi === '学习')).toBe(false);
      expect(foils.every((v) => !isAmbiguousCharPickFoil(xue, v))).toBe(true);
    }
  });
});
