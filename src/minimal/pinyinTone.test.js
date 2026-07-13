import { describe, it, expect } from 'vitest';
import { parseTone, applyTone, makeTonePair, makeMultiTonePair, makeMultiTonePairSeeded, foldPinyin, splitPinyinSyllables, parseSyllable } from './pinyinTone.js';
import VOCAB from '../hsk-vocabulary.json';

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

describe('splitPinyinSyllables', () => {
  it('splits an unspaced multi-syllable word on its tone-mark heads', () => {
    expect(splitPinyinSyllables('zhōngxuéshēng')).toEqual(['zhōng', 'xué', 'shēng']);
    expect(splitPinyinSyllables('nǐhǎo')).toEqual(['nǐ', 'hǎo']);
  });

  it('resolves consonant-onset attachment (fàn+guǎn, not fàng+uǎn)', () => {
    expect(splitPinyinSyllables('fànguǎn')).toEqual(['fàn', 'guǎn']);
    expect(splitPinyinSyllables('wǒmen')).toEqual(['wǒ', 'men']);
  });

  it('attaches a neutral-tone tail as its own syllable', () => {
    expect(splitPinyinSyllables('māma')).toEqual(['mā', 'ma']);
    expect(splitPinyinSyllables('xièxie')).toEqual(['xiè', 'xie']);
    expect(splitPinyinSyllables('jìde')).toEqual(['jì', 'de']);
  });

  it('trims and splits spaced / apostrophe / hyphen entries', () => {
    expect(splitPinyinSyllables('xiè xie')).toEqual(['xiè', 'xie']);
    expect(splitPinyinSyllables("nǚ'ér")).toEqual(['nǚ', 'ér']);
    expect(splitPinyinSyllables('yīlù-píng’ān')).toEqual(['yī', 'lù', 'píng', 'ān']);
  });

  it('keeps a genuine two-syllable word split even without an apostrophe (dì+èr)', () => {
    expect(splitPinyinSyllables('dìèr')).toEqual(['dì', 'èr']);
  });

  it('handles erhua only as a last resort (trailing -r stays on its syllable)', () => {
    expect(splitPinyinSyllables('zhèr')).toEqual(['zhèr']);
    expect(splitPinyinSyllables('yīdiǎnr')).toEqual(['yī', 'diǎnr']);
    expect(splitPinyinSyllables('wánr')).toEqual(['wánr']);
  });

  it('is safe on empty / nullish input', () => {
    expect(splitPinyinSyllables('')).toEqual([]);
    expect(splitPinyinSyllables(undefined)).toEqual([]);
    expect(splitPinyinSyllables(null)).toEqual([]);
  });
});

describe('parseSyllable', () => {
  it('longest-matches the two-letter retroflex initials over z/c/s', () => {
    expect(parseSyllable('zhōng')).toEqual({ initial: 'zh', final: 'ong', tone: 1 });
    expect(parseSyllable('shī')).toEqual({ initial: 'sh', final: 'i', tone: 1 });
    expect(parseSyllable('zài')).toEqual({ initial: 'z', final: 'ai', tone: 4 });
  });

  it('normalizes y/w zero-initial spellings to their phonological final', () => {
    expect(parseSyllable('yī')).toEqual({ initial: '', final: 'i', tone: 1 });
    expect(parseSyllable('yǎo')).toEqual({ initial: '', final: 'iao', tone: 3 });
    expect(parseSyllable('wǔ')).toEqual({ initial: '', final: 'u', tone: 3 });
    expect(parseSyllable('wǒ')).toEqual({ initial: '', final: 'uo', tone: 3 });
    expect(parseSyllable('yuè')).toEqual({ initial: '', final: 'üe', tone: 4 });
  });

  it('folds u→ü after j/q/x and preserves ü after l/n', () => {
    expect(parseSyllable('jué')).toEqual({ initial: 'j', final: 'üe', tone: 2 });
    expect(parseSyllable('qù')).toEqual({ initial: 'q', final: 'ü', tone: 4 });
    expect(parseSyllable('lǜ')).toEqual({ initial: 'l', final: 'ü', tone: 4 });
    expect(parseSyllable('lù')).toEqual({ initial: 'l', final: 'u', tone: 4 });
  });

  it('reads the neutral tone as 0', () => {
    expect(parseSyllable('ma')).toEqual({ initial: 'm', final: 'a', tone: 0 });
    expect(parseSyllable('de')).toEqual({ initial: 'd', final: 'e', tone: 0 });
  });

  it('keeps 儿/二 (er) intact but drops the erhua -r suffix from other syllables', () => {
    expect(parseSyllable('ér')).toEqual({ initial: '', final: 'er', tone: 2 });
    expect(parseSyllable('diǎnr')).toEqual({ initial: 'd', final: 'ian', tone: 3 });
    expect(parseSyllable('zhèr')).toEqual({ initial: 'zh', final: 'e', tone: 4 });
  });
});

// The parser exists to diagnose real vocab, so it must survive every entry:
// no throw, every syllable yields a non-empty final, and nothing is left
// un-segmented (a syllable carrying 2+ tone marks means a chunk fell through).
describe('parseSyllable/splitPinyinSyllables — full HSK 1–3 vocab smoke test', () => {
  const TONE_MARK = /[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/g;
  it('parses every vocab entry cleanly', () => {
    const bad = [];
    for (const e of VOCAB) {
      let syls;
      try { syls = splitPinyinSyllables(e.pinyin); }
      catch (err) { bad.push([e.id, e.pinyin, 'threw:' + err.message]); continue; }
      if (!syls.length) { bad.push([e.id, e.pinyin, 'no-syllables']); continue; }
      for (const s of syls) {
        if ((s.match(TONE_MARK) || []).length >= 2) bad.push([e.id, e.pinyin, 'unsegmented:' + s]);
        const p = parseSyllable(s);
        if (!p.final) bad.push([e.id, e.pinyin, 'empty-final:' + s]);
      }
    }
    // Coverage is 100% except syllabic-nasal INTERJECTIONS (嗯 "ń" — a bare
    // nasal grunt with no initial/final to decompose, irrelevant to the ledger).
    // Anything else surfaces exactly which entry the parser can't yet handle.
    const SYLLABIC_NASALS = new Set(['嗯', '呣', '唔']);
    const unexpected = bad.filter(([id]) => !SYLLABIC_NASALS.has(id));
    expect({ count: unexpected.length, examples: unexpected.slice(0, 10) }).toEqual({ count: 0, examples: [] });
    expect(VOCAB.length).toBeGreaterThan(2000);
  });
});
