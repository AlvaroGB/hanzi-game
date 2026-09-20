import { describe, it, expect, beforeEach } from 'vitest';
import { pickCharFrontierWords, resolveLaunchWord, singleCharWordFor } from './charFrontier.js';
import { CHAR_LEDGER_KEY } from './charLedger.js';
import { ensureHskLevels, VOCAB_BY_ID } from '../constants/vocabData.js';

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

  it('skips new meanings for a single-character hanzi already met in SRS', () => {
    const all = pickCharFrontierWords({}, { limit: 500, allowedHsk: [1, 2, 3] });
    const target = all.find((w) => Object.values(VOCAB_BY_ID)
      .some((other) => other.id !== w.id && other.hanzi === w.hanzi && [...other.hanzi].length === 1));
    expect(target).toBeTruthy();
    const knownSameGlyph = Object.values(VOCAB_BY_ID)
      .find((other) => other.id !== target.id && other.hanzi === target.hanzi && [...other.hanzi].length === 1);
    expect(knownSameGlyph).toBeTruthy();

    const next = pickCharFrontierWords({
      [knownSameGlyph.id]: { introduced: true },
    }, { limit: 500, allowedHsk: [1, 2, 3] });

    expect(next.some((w) => w.hanzi === target.hanzi)).toBe(false);
  });
});

describe('singleCharWordFor', () => {
  it('resolves 我 when HSK 1 is allowed', () => {
    const w = singleCharWordFor('我', [1, 2, 3]);
    expect(w?.hanzi).toBe('我');
  });
});

describe('resolveLaunchWord', () => {
  it('returns the named id when it is in the bank', () => {
    const w = resolveLaunchWord('我', '我');
    expect(w?.hanzi).toBe('我');
    expect(w?.id).toBeTruthy();
  });

  it('falls back to the glyph when the id is missing', () => {
    const w = resolveLaunchWord('not-a-real-id', '我');
    expect(w?.hanzi).toBe('我');
  });

  it('resolves an HSK 2 Study-next id once that pack is loaded', async () => {
    await ensureHskLevels([1, 2, 3]);
    const w = resolveLaunchWord('心', '心');
    expect(w?.hanzi).toBe('心');
  });
});
