import { describe, it, expect } from 'vitest';
import { segmentSentence, readingStats, isPunct } from './segment.js';

// A tiny gloss dictionary standing in for the HSK vocab map.
const dict = new Map([
  ['我', { py: 'wǒ', en: 'I' }],
  ['有', { py: 'yǒu', en: 'to have' }],
  ['一只', { py: 'yì zhī', en: 'one (animal)' }],
  ['狗', { py: 'gǒu', en: 'dog' }],
  ['它', { py: 'tā', en: 'it' }],
  ['叫', { py: 'jiào', en: 'to be called' }],
]);

describe('segmentSentence', () => {
  it('greedily prefers the longest dictionary match', () => {
    const toks = segmentSentence('我有一只狗', { dict, known: ['我', '有'], seed: '狗' });
    expect(toks.map(t => t.text)).toEqual(['我', '有', '一只', '狗']);
  });

  it('tags the seed and studied words as seed / known', () => {
    const toks = segmentSentence('我有一只狗', { dict, known: ['我', '有'], seed: '狗' });
    const byText = Object.fromEntries(toks.map(t => [t.text, t.status]));
    expect(byText['我']).toBe('known');
    expect(byText['有']).toBe('known');
    expect(byText['狗']).toBe('seed');
  });

  it('tags every not-yet-known word as new — not just the ones the model flagged', () => {
    // 一只 is a real dictionary word the learner hasn't studied; with no
    // newWords entry the model never flagged it, yet the learner still doesn't
    // know it — so it must surface as "new" (and get highlighted), carrying its
    // dictionary gloss for tap-to-reveal.
    const toks = segmentSentence('我有一只狗', { dict, known: ['我', '有'], seed: '狗' });
    const yz = toks.find(t => t.text === '一只');
    expect(yz.status).toBe('new');
    expect(yz.gloss).toEqual({ py: 'yì zhī', en: 'one (animal)' });
  });

  it('tags this-step new words and carries their gloss', () => {
    const toks = segmentSentence('它叫小白', {
      dict, known: [], seed: '狗',
      newWords: [{ zh: '小白', py: 'Xiǎobái', en: 'Little White' }],
    });
    const xb = toks.find(t => t.text === '小白');
    expect(xb.status).toBe('new');
    expect(xb.gloss).toEqual({ py: 'Xiǎobái', en: 'Little White' });
  });

  it('emits punctuation and unknown chars as their own tokens', () => {
    const toks = segmentSentence('我，王', { dict, known: ['我'] });
    expect(toks.map(t => [t.text, t.kind])).toEqual([
      ['我', 'word'], ['，', 'punct'], ['王', 'word'],
    ]);
    expect(toks[2].status).toBe('new'); // 王 not known by the learner → new
    expect(toks[2].gloss).toBe(null);   // not in the dict, so no gloss to show
  });

  it('records each token start offset for highlight ranges', () => {
    const toks = segmentSentence('我有一只狗', { dict });
    expect(toks.map(t => t.start)).toEqual([0, 1, 2, 4]);
  });

  it('handles empty / non-string input gracefully', () => {
    expect(segmentSentence('', {})).toEqual([]);
    expect(segmentSentence(null, {})).toEqual([]);
    expect(segmentSentence(undefined)).toEqual([]);
  });
});

describe('readingStats', () => {
  it('counts seed + known as readable, excludes punctuation', () => {
    const toks = segmentSentence('我有一只狗。', { dict, known: ['我', '有'], seed: '狗' });
    const s = readingStats(toks);
    expect(s.total).toBe(4);   // 我 有 一只 狗 — not the 。
    expect(s.known).toBe(3);   // 我 有 (known) + 狗 (seed)
    expect(s.pct).toBe(75);
  });

  it('counts freshly-introduced words separately', () => {
    const toks = segmentSentence('它叫小白', {
      dict, known: ['它', '叫'], seed: '狗',
      newWords: [{ zh: '小白', py: 'Xiǎobái', en: 'Little White' }],
    });
    const s = readingStats(toks);
    expect(s.fresh).toBe(1);
    expect(s.known).toBe(2);
    expect(s.total).toBe(3);
  });

  it('is zero-safe on an empty sentence', () => {
    expect(readingStats([])).toEqual({ known: 0, total: 0, fresh: 0, pct: 0 });
  });
});

describe('isPunct', () => {
  it('recognises Chinese and ASCII punctuation', () => {
    for (const ch of '，。、？！：；') expect(isPunct(ch)).toBe(true);
    for (const ch of '我狗a') expect(isPunct(ch)).toBe(false);
  });

  it('recognises every quotation-mark variant', () => {
    // The bug a learner hit: a quote highlighted as a new word. Straight, curly,
    // and fullwidth quotes must all be punctuation, never vocabulary.
    for (const ch of '"\'""\'\'「」『』＂') expect(isPunct(ch)).toBe(true);
  });
});

describe('punctuation is never a learnable word', () => {
  it('never tags a quotation mark as a word/new (regression)', () => {
    // A quoted sentence: the quotes must come back as punct, only 我 as a word.
    const toks = segmentSentence('我"狗"', { dict, known: [] });
    const quotes = toks.filter(t => t.text === '"');
    expect(quotes.length).toBe(2);
    expect(quotes.every(t => t.kind === 'punct')).toBe(true);
    // No token of any kind 'word' is a quote, so nothing surfaces as "new".
    expect(toks.some(t => t.kind === 'word' && isPunct(t.text))).toBe(false);
  });

  it('drops a punctuation-only newWords entry the model emits', () => {
    // {zh:'"'} must not enter the match dictionary or carry a gloss.
    const toks = segmentSentence('我狗', {
      dict, known: [],
      newWords: [{ zh: '"', py: '', en: 'quote' }, { zh: '狗', py: 'gǒu', en: 'dog' }],
    });
    expect(toks.some(t => t.text === '"')).toBe(false);
    expect(toks.find(t => t.text === '狗').gloss).toEqual({ py: 'gǒu', en: 'dog' });
  });
});
