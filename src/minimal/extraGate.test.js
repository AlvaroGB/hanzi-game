import { describe, expect, it } from 'vitest';
import { applyExtraGate, extraKeepRate, isExtraLearned } from './extraGate.js';

function band(hsk, count) {
  return Array.from({ length: count }, (_, i) => ({
    id: `h${hsk}-${i}`,
    hsk,
    hanzi: '字',
    english: 'word',
  }));
}

function learn(srs, words, count) {
  words.slice(0, count).forEach((word) => {
    srs[word.id] = { introduced: true };
  });
}

describe('extra gate', () => {
  const hsk1 = band(1, 10);
  const hsk2 = band(2, 10);
  const hsk3 = band(3, 10);
  const bank = [...hsk1, ...hsk2, ...hsk3];

  it('does not treat a seen-only card as learned', () => {
    expect(isExtraLearned(null)).toBe(false);
    expect(isExtraLearned({ studied: true, lastSeen: 5 })).toBe(false);
    expect(isExtraLearned({ introduced: true })).toBe(true);
    expect(isExtraLearned({ recall: { repetitions: 1 } })).toBe(true);
  });

  it('uses 0.02 while HSK 1 is under 80%', () => {
    const srs = {};
    learn(srs, hsk1, 7);
    learn(srs, hsk2, 10);
    learn(srs, hsk3, 10);
    expect(extraKeepRate(srs, bank)).toBe(0.02);
  });

  it('uses 0.10 once HSK 1 is at 80% and HSK 2 is not', () => {
    const srs = {};
    learn(srs, hsk1, 8);
    learn(srs, hsk2, 7);
    learn(srs, hsk3, 10);
    expect(extraKeepRate(srs, bank)).toBe(0.1);
  });

  it('uses 0.30 once HSK 1 and 2 are at 80% and HSK 3 is not', () => {
    const srs = {};
    learn(srs, hsk1, 8);
    learn(srs, hsk2, 8);
    learn(srs, hsk3, 7);
    expect(extraKeepRate(srs, bank)).toBe(0.3);
  });

  it('stops gating once every band is at least 80% learned', () => {
    const srs = {};
    learn(srs, hsk1, 8);
    learn(srs, hsk2, 8);
    learn(srs, hsk3, 8);
    expect(extraKeepRate(srs, bank)).toBe(1);
    const pool = [...bank, { id: 'A', hsk: 0 }, { id: 'B', hsk: 0 }];
    expect(applyExtraGate(pool, srs, bank).filter((word) => word.hsk === 0)).toHaveLength(2);
  });

  it('keeps learned extras and at most one unlearned extra', () => {
    const srs = {};
    learn(srs, hsk1, 5);
    srs.learned = { introduced: true };
    const pool = [
      ...bank,
      { id: 'learned', hsk: 0 },
      { id: 'A', hsk: 0 },
      { id: 'B', hsk: 0 },
    ];
    const missed = applyExtraGate(pool, srs, bank, () => 0.5);
    expect(missed.map((word) => word.id)).toContain('learned');
    expect(missed.some((word) => word.id === 'A' || word.id === 'B')).toBe(false);

    let n = 0;
    const kept = applyExtraGate(pool, srs, bank, () => {
      n += 1;
      return 0;
    });
    expect(kept.filter((word) => word.hsk === 0).map((word) => word.id)).toEqual(['learned', 'A']);
  });
});
