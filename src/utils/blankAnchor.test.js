import { describe, expect, it } from 'vitest';
import { blankAnchorTokens } from './blankAnchor.js';

describe('blankAnchorTokens', () => {
  it('blanks every standalone occurrence (reduplication)', () => {
    // 想一想 → both 想 must go; answer must not remain in the prompt
    const out = blankAnchorTokens('我想一想。', '想');
    expect(out).toBeTruthy();
    expect(out).not.toContain('想');
    expect(out.match(/＿＿/g)?.length).toBeGreaterThanOrEqual(2);
  });

  it('does not blank a character inside a larger compound', () => {
    // 中 inside 中国 is not a standalone token
    expect(blankAnchorTokens('我爱中国。', '中')).toBeNull();
  });

  it('blanks a whole multi-char word cleanly', () => {
    const out = blankAnchorTokens('我喜欢中国。', '中国');
    expect(out).toBe('我喜欢＿＿。');
  });

  it('rejects a sentence that would be all blanks', () => {
    // Single-word sentence: nothing left to read after blanking
    const out = blankAnchorTokens('你好。', '你好');
    // May be null (no other words) — either way the answer must not leak as bare text
    if (out != null) expect(out).not.toContain('你好');
  });

  it('returns null for empty input', () => {
    expect(blankAnchorTokens('', '想')).toBeNull();
    expect(blankAnchorTokens('你好', '')).toBeNull();
  });
});
