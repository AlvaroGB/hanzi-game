import { describe, expect, it } from 'vitest';
import { looseMatches, sampleAddsContext } from './ProductionCard.jsx';

describe('looseMatches (ASR auto-grade)', () => {
  it('accepts exact match', () => {
    expect(looseMatches('你好', '你好')).toBe(true);
  });

  it('accepts a longer utterance that contains the full target', () => {
    expect(looseMatches('我说你好', '你好')).toBe(true);
  });

  it('strips punctuation before comparing', () => {
    expect(looseMatches('你好。', '你好')).toBe(true);
  });

  it('rejects a partial substring of the target (好 ≠ 你好)', () => {
    expect(looseMatches('好', '你好')).toBe(false);
  });

  it('rejects a shorter fragment inside a longer target (学 ≠ 学生)', () => {
    expect(looseMatches('学', '学生')).toBe(false);
  });

  it('rejects unrelated words', () => {
    expect(looseMatches('谢谢', '你好')).toBe(false);
  });
});

describe('sampleAddsContext', () => {
  it('hides a sentence that is just the word plus punctuation', () => {
    expect(sampleAddsContext({ zh: '不客气!' }, { hanzi: '不客气' })).toBe(false);
    expect(sampleAddsContext({ zh: '不客气。' }, { hanzi: '不客气' })).toBe(false);
    expect(sampleAddsContext({ zh: '不客气' }, { hanzi: '不客气' })).toBe(false);
  });

  it('keeps a real extra sentence', () => {
    expect(sampleAddsContext({ zh: '谢谢你' }, { hanzi: '谢谢' })).toBe(true);
  });
});
