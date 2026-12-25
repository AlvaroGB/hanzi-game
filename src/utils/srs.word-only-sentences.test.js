import { describe, it, expect } from 'vitest';
import { pickSentenceShadowSentence } from './srs.js';

describe('shadow sentence skips examples that only repeat the word', () => {
  const word = { id: 'bukeqi', hanzi: '不客气' };
  it('ignores 不客气！ when a real sentence exists', () => {
    const ex = { bukeqi: [{ zh: '不客气！' }, { zh: '你帮了我,不客气。' }] };
    expect(pickSentenceShadowSentence(word, ex).zh).toBe('你帮了我,不客气。');
  });
  it('returns null when only the word-only example exists', () => {
    expect(pickSentenceShadowSentence(word, { bukeqi: [{ zh: '不客气!' }] })).toBeNull();
  });
});
