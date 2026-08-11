/* @vitest-environment jsdom */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { pickPool } from './Study.jsx';
import { ALL_VOCAB } from '../constants/vocabData.js';
import { setCharStatus, clearCharLedgerForTests, buildStatusMap } from './charLedger.js';

const hsk1 = ALL_VOCAB.filter((v) => v.hsk === 1);

beforeEach(() => {
  clearCharLedgerForTests();
});
afterEach(() => {
  clearCharLedgerForTests();
});

function studiedCard() {
  return {
    introduced: true,
    everCorrect: true,
    lastSeen: Date.now(),
    recall: { repetitions: 2, interval: 1, easeFactor: 2.5, nextReview: Date.now() - 1000 },
  };
}

describe('pickPool reviewLearning', () => {
  it('only serves studied words that use Learning glyphs, never brand-new', () => {
    const xue = hsk1.find((v) => v.hanzi === '学') || hsk1.find((v) => [...v.hanzi].includes('学'));
    const wo = hsk1.find((v) => v.hanzi === '我');
    expect(xue && wo).toBeTruthy();
    setCharStatus('学', 'learning', { source: 'manual' });

    const srsMap = {
      [xue.id]: studiedCard(),
      [wo.id]: studiedCard(),
    };

    const pool = pickPool([1], srsMap, 12, null, false, null, null, false, { reviewLearning: true });
    expect(pool.length).toBeGreaterThan(0);

    const learning = new Set();
    for (const [ch, st] of buildStatusMap(srsMap)) {
      if (st === 'learning') learning.add(ch);
    }
    expect(learning.has('学')).toBe(true);

    for (const c of pool) {
      expect(srsMap[c.word.id]).toBeTruthy();
      expect([...c.word.hanzi].some((ch) => learning.has(ch))).toBe(true);
    }
    // Pure 我 (not Learning) should not monopolize / appear when it has no Learning glyph
    expect(pool.every((c) => c.word.id === wo.id)).toBe(false);
  });

  it('returns empty when the Learning set is empty', () => {
    // No ledger marks and no SRS-derived Learning glyphs.
    const pool = pickPool([1], {}, 12, null, false, null, null, false, { reviewLearning: true });
    expect(pool).toEqual([]);
  });
});
