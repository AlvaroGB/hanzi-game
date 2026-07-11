import { describe, it, expect } from 'vitest';
import { parseTone, applyTone, makeTonePair, makeMultiTonePair, makeMultiTonePairSeeded, foldPinyin } from './pinyinTone.js';

describe('foldPinyin (forgiving Library search key)', () => {
  it('a toneless query folds to the same key as the tone-marked pinyin', () => {
    expect(foldPinyin('nihao')).toBe(foldPinyin('nǐhǎo'));
    expect(foldPinyin('shangban')).toBe(foldPinyin('shàngbān'));
  });

  it('is space-insensitive both ways (vocab has no spaces; users type them)', () => {
    expect(foldPinyin('ni hao')).toBe('nihao');
    expect(foldPinyin('nǐ hǎo')).toBe('nihao');
    expect(foldPinyin('nǐhǎo')).toBe('nihao');
  });

  it('folds ü and its ASCII stand-in "v" to plain u', () => {
    expect(foldPinyin('lǜ')).toBe('lu');
    expect(foldPinyin('lv')).toBe('lu');
    expect(foldPinyin('nǚ')).toBe(foldPinyin('nu'));
  });

  it('substring search: a folded query is contained in the folded pinyin', () => {
    expect(foldPinyin('zhōngxuéshēng').includes(foldPinyin('xuesheng'))).toBe(true);
    expect(foldPinyin('qǐchuáng').includes(foldPinyin('qi chuang'))).toBe(true);
  });

  it('empty / nullish input is safe', () => {
    expect(foldPinyin('')).toBe('');
    expect(foldPinyin(undefined)).toBe('');
    expect(foldPinyin(null)).toBe('');
  });
});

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

describe('makeMultiTonePairSeeded (drill ↔ baker agreement)', () => {
  it('is deterministic for a given seed', () => {
    const a = makeMultiTonePairSeeded('àiqíng', 'love_id');
    const b = makeMultiTonePairSeeded('àiqíng', 'love_id');
    expect(a).toEqual(b);
    expect(a.correct).toBe('àiqíng');
    expect(a.wrong).not.toBe('àiqíng');
    // still a single-character (single-tone) swap
    const diffs = [...a.correct].filter((ch, idx) => ch !== a.wrong[idx]);
    expect(diffs.length).toBe(1);
  });

  it('different seeds can pick different foils, but each is stable', () => {
    const x = makeMultiTonePairSeeded('zhōngxuéshēng', 'w1').wrong;
    const y = makeMultiTonePairSeeded('zhōngxuéshēng', 'w1').wrong;
    expect(x).toBe(y); // same seed → same foil, every time
  });

  it('returns null when there is nothing to swap', () => {
    expect(makeMultiTonePairSeeded('de', 'x')).toBeNull();
  });
});
