/* @vitest-environment jsdom */
import { describe, expect, it } from 'vitest';
import { VOCAB_BY_ID } from '../constants/vocabData.js';
import { groundedExamples, wordExampleSentence } from './Study.jsx';

describe('groundedExamples — redundant word-only examples', () => {
  const word = Object.values(VOCAB_BY_ID).find((w) => w.hanzi === '不客气');

  it('drops an example that only repeats the word (不客气 → 不客气！)', () => {
    expect(word).toBeTruthy();
    expect(groundedExamples(word, new Set([word.id])).some((s) => s.zh.replace(/[！。]/g, '') === '不客气')).toBe(false);
    expect(wordExampleSentence(word, new Set([word.id]))).toBeNull();
  });

  it('keeps the raw bank (studiedIds == null) for audio audits', () => {
    expect(groundedExamples(word, null).length).toBeGreaterThan(0);
  });
});

describe('pickSessionPayoff — no word-only examples', () => {
  it('never returns an example that only repeats the word', async () => {
    const { pickSessionPayoff } = await import('./Study.jsx');
    const word = Object.values(VOCAB_BY_ID).find((w) => w.hanzi === '不客气');
    const r = pickSessionPayoff([{ word }], new Set([word.id]));
    if (r) expect(r.sample.zh.replace(/[！。]/g, '')).not.toBe('不客气');
  });
});
