import { describe, it, expect, beforeEach } from 'vitest';
import {
  sentenceKey,
  getLoadedSentenceVocab,
  isSentenceVocabLoaded,
  __setLoadedSentenceVocabForTest,
} from './sentenceVocab.js';

describe('sentenceKey', () => {
  it('joins headword and index deterministically', () => {
    expect(sentenceKey('学习', 0)).toBe('学习|0');
    expect(sentenceKey('坏_broken', 3)).toBe('坏_broken|3');
  });
});

describe('sync sentence-vocab access (getLoadedSentenceVocab)', () => {
  beforeEach(() => __setLoadedSentenceVocabForTest(null));

  it('returns null before the index is loaded (never throws)', () => {
    expect(isSentenceVocabLoaded()).toBe(false);
    expect(getLoadedSentenceVocab('学习', 0)).toBeNull();
  });

  it('returns coverage once the index is injected', () => {
    __setLoadedSentenceVocabForTest({ '学习|0': [['我', '学习', '中文'], 0] });
    expect(isSentenceVocabLoaded()).toBe(true);
    expect(getLoadedSentenceVocab('学习', 0)).toEqual({ ids: ['我', '学习', '中文'], unknownCount: 0 });
  });

  it('returns null for an unindexed sentence even when loaded', () => {
    __setLoadedSentenceVocabForTest({ '学习|0': [['我'], 0] });
    expect(getLoadedSentenceVocab('学习', 99)).toBeNull();
  });

  it('surfaces unknownCount', () => {
    __setLoadedSentenceVocabForTest({ '难|0': [['这', '很', '难'], 2] });
    expect(getLoadedSentenceVocab('难', 0)).toEqual({ ids: ['这', '很', '难'], unknownCount: 2 });
  });
});
