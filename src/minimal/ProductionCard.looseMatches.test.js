import { describe, expect, it } from 'vitest';
import { looseMatches } from './ProductionCard.jsx';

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
