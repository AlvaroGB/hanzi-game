import { describe, it, expect, beforeEach } from 'vitest';
import { annotateTaleLine, taleCharKnownShare, taleCharStats } from './taleCharHighlight.js';
import { setCharStatus, clearCharLedgerForTests } from './charLedger.js';

beforeEach(() => {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
  };
  clearCharLedgerForTests();
});

describe('annotateTaleLine', () => {
  it('returns empty for empty input', () => {
    expect(annotateTaleLine('')).toEqual([]);
    expect(annotateTaleLine(null)).toEqual([]);
  });

  it('marks punctuation as other', () => {
    const a = annotateTaleLine('你好。');
    expect(a.map((t) => t.ch).join('')).toBe('你好。');
    expect(a[2].status).toBe('other');
  });

  it('defaults hanzi to unknown without ledger', () => {
    const a = annotateTaleLine('你好');
    expect(a.every((t) => t.status === 'unknown')).toBe(true);
  });

  it('respects learned and learning marks', () => {
    setCharStatus('你', 'learned', { source: 'manual' });
    setCharStatus('好', 'learning', { source: 'manual' });
    const a = annotateTaleLine('你好');
    expect(a[0]).toMatchObject({ ch: '你', status: 'learned' });
    expect(a[1]).toMatchObject({ ch: '好', status: 'learning' });
  });
});

describe('taleCharKnownShare / taleCharStats', () => {
  const story = {
    sentences: [
      { zh: '你好吗？' },
      { zh: '我很好。' },
    ],
  };

  it('counts unique hanzi', () => {
    const s = taleCharStats(story, {});
    // 你 好 吗 我 很 — 5 unique (好 repeats)
    expect(s.total).toBe(5);
    expect(s.unknown).toBe(5);
    expect(s.learnedShare).toBe(0);
    expect(taleCharKnownShare(story, {})).toBe(0);
  });

  it('raises share when chars are learned', () => {
    setCharStatus('你', 'learned', { source: 'manual' });
    setCharStatus('好', 'learned', { source: 'manual' });
    setCharStatus('我', 'learned', { source: 'manual' });
    const s = taleCharStats(story, {});
    expect(s.learned).toBe(3);
    expect(s.learnedShare).toBeCloseTo(3 / 5, 5);
    expect(taleCharKnownShare(story, {})).toBeCloseTo(3 / 5, 5);
  });
});
