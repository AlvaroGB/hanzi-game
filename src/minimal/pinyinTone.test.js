import { describe, it, expect } from 'vitest';
import { parseTone, applyTone, makeTonePair, makeMultiTonePair } from './pinyinTone.js';

// The make*Pair functions use Math.random for tone/syllable choice, so we
// assert on invariants that must hold for *every* random outcome rather than
// exact strings. Each randomized case is run many times to exercise branches.
const RUNS = 50;

describe('parseTone', () => {
  it('finds the tone-marked vowel and its tone number', () => {
    expect(parseTone('mā')).toEqual({ pos: 1, vowel: 'a', tone: 1 });
    expect(parseTone('hǎo')).toEqual({ pos: 1, vowel: 'a', tone: 3 });
    expect(parseTone('lǜ')).toEqual({ pos: 1, vowel: 'ü', tone: 4 });
  });

  it('returns the first tone mark in a multi-syllable string', () => {
    // zhōngxué → z(0) h(1) ō(2): the ō is the first mark
    expect(parseTone('zhōngxué')).toEqual({ pos: 2, vowel: 'o', tone: 1 });
  });

  it('reports no tone for a neutral / unmarked syllable', () => {
    expect(parseTone('de')).toEqual({ pos: -1, vowel: null, tone: 0 });
    expect(parseTone('')).toEqual({ pos: -1, vowel: null, tone: 0 });
  });
});

describe('applyTone', () => {
  it('rewrites the marked vowel to a different tone', () => {
    expect(applyTone('mā', 2)).toBe('má');
    expect(applyTone('mā', 3)).toBe('mǎ');
    expect(applyTone('mā', 4)).toBe('mà');
  });

  it('only touches the first marked vowel, leaving the rest intact', () => {
    // hǎo → tone 2 on the ǎ → háo
    expect(applyTone('hǎo', 2)).toBe('háo');
  });

  it('preserves the ü vowel family', () => {
    expect(applyTone('lǜ', 3)).toBe('lǚ');
  });

  it('returns the input unchanged when there is no tone mark', () => {
    expect(applyTone('de', 2)).toBe('de');
  });
});

describe('makeTonePair', () => {
  it('returns null for a syllable with no tone (nothing to swap)', () => {
    expect(makeTonePair('de')).toBeNull();
  });

  it('keeps the correct form and swaps to a genuinely different tone', () => {
    for (let i = 0; i < RUNS; i++) {
      const pair = makeTonePair('hǎo');
      expect(pair).not.toBeNull();
      expect(pair.correct).toBe('hǎo');
      expect(pair.wrong).not.toBe('hǎo');
      expect(pair.wrongTone).not.toBe(pair.correctTone);
      expect(pair.correctTone).toBe(3);
      // wrong must be a valid re-toning of the same syllable
      expect(applyTone('hǎo', pair.wrongTone)).toBe(pair.wrong);
    }
  });
});

describe('makeMultiTonePair', () => {
  it('returns null when there are no tone marks', () => {
    expect(makeMultiTonePair('de')).toBeNull();
    expect(makeMultiTonePair('')).toBeNull();
  });

  it('keeps correct intact and changes exactly one character', () => {
    for (let i = 0; i < RUNS; i++) {
      const pair = makeMultiTonePair('zhōngxuéshēng');
      expect(pair).not.toBeNull();
      expect(pair.correct).toBe('zhōngxuéshēng');
      expect(pair.wrong).not.toBe(pair.correct);
      expect(pair.wrong.length).toBe(pair.correct.length);
      // exactly one position differs
      const diffs = [...pair.correct].filter((ch, idx) => ch !== pair.wrong[idx]);
      expect(diffs.length).toBe(1);
    }
  });

  it('works on a single-syllable word too', () => {
    for (let i = 0; i < RUNS; i++) {
      const pair = makeMultiTonePair('mā');
      expect(pair).not.toBeNull();
      expect(pair.correct).toBe('mā');
      expect(['má', 'mǎ', 'mà']).toContain(pair.wrong);
    }
  });
});
