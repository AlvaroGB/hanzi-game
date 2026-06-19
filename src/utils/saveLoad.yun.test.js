import { describe, it, expect } from 'vitest';
import { unionYunFacts, mergeSaves } from './saveLoad.js';

describe('unionYunFacts', () => {
  it('unions across devices, dedupes case/space-insensitively, caps at 60', () => {
    expect(unionYunFacts(['has a cat'], ['HAS  a cat', 'lives in Madrid']))
      .toEqual(['has a cat', 'lives in Madrid']);
    expect(unionYunFacts(null, undefined)).toEqual([]);
    const big = Array.from({ length: 80 }, (_, i) => `f${i}`);
    expect(unionYunFacts(big, []).length).toBe(60);
  });
});

describe('mergeSaves carries Yun facts', () => {
  const save = (over = {}) => ({ srsMap: {}, stats: {}, ...over });

  it('unions yunFacts from both sides', () => {
    const merged = mergeSaves(
      save({ yunFacts: ['likes tea'] }),
      save({ yunFacts: ['has a sister', 'likes tea'] }),
    );
    expect(merged.yunFacts).toEqual(['likes tea', 'has a sister']);
  });

  it('omits yunFacts entirely when neither side has any', () => {
    expect('yunFacts' in mergeSaves(save(), save())).toBe(false);
  });
});
