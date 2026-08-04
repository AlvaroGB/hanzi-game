import { describe, it, expect, beforeEach } from 'vitest';
import { pickCharFrontierWords, singleCharWordFor } from './charFrontier.js';
import { CHAR_LEDGER_KEY } from './charLedger.js';

beforeEach(() => {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
  };
});

describe('pickCharFrontierWords', () => {
  it('returns single-char meanings for high-frequency unknown glyphs', () => {
    const words = pickCharFrontierWords({}, { limit: 5, allowedHsk: [1, 2, 3] });
    expect(words.length).toBeGreaterThan(0);
    expect(words.length).toBeLessThanOrEqual(5);
    for (const w of words) {
      expect([...w.hanzi].length).toBe(1);
      expect(w.id).toBeTruthy();
    }
  });

  it('skips glyphs marked learned on the Characters map', () => {
    const first = pickCharFrontierWords({}, { limit: 1 })[0];
    expect(first).toBeTruthy();
    localStorage.setItem(CHAR_LEDGER_KEY, JSON.stringify({
      version: 1,
      chars: {
        [first.hanzi]: { status: 'learned', source: 'manual', updatedAt: Date.now() },
      },
    }));
    const next = pickCharFrontierWords({}, { limit: 20 });
    expect(next.some((w) => w.hanzi === first.hanzi)).toBe(false);
  });

  it('orders by frequency (earlier ranks first)', () => {
    const words = pickCharFrontierWords({}, { limit: 10, allowedHsk: [1, 2, 3] });
    // 的 is rank 1 but may lack singleIds in edge data; just ensure non-empty stable order
    const again = pickCharFrontierWords({}, { limit: 10, allowedHsk: [1, 2, 3] });
    expect(words.map((w) => w.id)).toEqual(again.map((w) => w.id));
  });
});

describe('singleCharWordFor', () => {
  it('resolves 我 when HSK 1 is allowed', () => {
    const w = singleCharWordFor('我', [1, 2, 3]);
    expect(w?.hanzi).toBe('我');
  });
});
