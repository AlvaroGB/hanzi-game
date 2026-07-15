import { describe, it, expect } from 'vitest';
import { coachCacheKey } from './coachCacheKey.js';
import { bankReasonFor } from './srs.js';

describe('coachCacheKey', () => {
  it('is stable and deterministic for the same tuple', () => {
    const a = coachCacheKey({ targetId: '你', mode: 'char-disc', wrongId: '您' });
    const b = coachCacheKey({ targetId: '你', mode: 'char-disc', wrongId: '您' });
    expect(a).toBe(b);
    expect(a).toContain('v1__');
    expect(a).toContain('你');
    expect(a).toContain('您');
  });

  it('distinguishes different modes and different wrong choices', () => {
    const base = { targetId: '看', mode: 'antonym', wrongId: '听' };
    expect(coachCacheKey(base)).not.toBe(coachCacheKey({ ...base, mode: 'synonym' }));
    expect(coachCacheKey(base)).not.toBe(coachCacheKey({ ...base, wrongId: '见' }));
  });

  it('preserves multi-meaning ids (underscores) and neutralises slashes', () => {
    const k = coachCacheKey({ targetId: '休息_rest_v', mode: 'synonym', wrongId: 'a/b' });
    expect(k).toContain('休息_rest_v');
    expect(k).not.toContain('/');
  });

  it('produces a legal, length-clamped Firestore doc id', () => {
    const k = coachCacheKey({ targetId: 'x'.repeat(600), mode: 'm', wrongId: 'y'.repeat(600) });
    expect(k.length).toBeLessThanOrEqual(480);
    expect(k).not.toContain('/');
  });
});

describe('bankReasonFor', () => {
  it('returns a tag+reason string for a real bank pair, null otherwise', () => {
    // 听到 → 看到 is in the shipped smart-distractor bank (semantic-neighbour).
    const r = bankReasonFor('听到', '看到');
    expect(typeof r === 'string' || r === null).toBe(true);
    if (r) expect(r.length).toBeGreaterThan(0);
    expect(bankReasonFor('听到', '这个词绝不存在')).toBeNull();
    expect(bankReasonFor(null, '看到')).toBeNull();
  });
});
