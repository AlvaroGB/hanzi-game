import { describe, expect, it } from 'vitest';
import {
  learningStockStats,
  maxFreshForSession,
  nearLearnedScore,
  LEARNING_STOCK_ELEVATED,
  LEARNING_STOCK_OVERLOAD,
  isMeaningLearned,
} from './knowledgeState.js';
import { pickPool } from './Study.jsx';
import { ALL_VOCAB } from '../constants/vocabData.js';

function learningCard(reps = 1) {
  return {
    everCorrect: true,
    lastSeen: Date.now(),
    recall: { repetitions: reps, nextReview: Date.now() + 86400000, interval: 1, easeFactor: 2.5 },
  };
}

function learnedCard() {
  // Three proof skills with reliable windows (legacy path: ≥2 reps each).
  return {
    everCorrect: true,
    lastSeen: Date.now(),
    recall: { repetitions: 3, nextReview: Date.now() + 86400000, interval: 3, easeFactor: 2.5 },
    reading: { repetitions: 3, nextReview: Date.now() + 86400000, interval: 3, easeFactor: 2.5 },
    listening: { repetitions: 3, nextReview: Date.now() + 86400000, interval: 3, easeFactor: 2.5 },
    production: { repetitions: 0, nextReview: 0, interval: 0, easeFactor: 2.5 },
  };
}

describe('learningStockStats', () => {
  it('classifies healthy / elevated / overload from Learning count', () => {
    const healthy = {};
    for (let i = 0; i < 10; i++) healthy[`w${i}`] = learningCard();
    expect(learningStockStats(healthy).level).toBe('healthy');
    expect(learningStockStats(healthy).learning).toBe(10);

    const elevated = {};
    for (let i = 0; i < LEARNING_STOCK_ELEVATED; i++) elevated[`w${i}`] = learningCard();
    expect(learningStockStats(elevated).level).toBe('elevated');
    expect(learningStockStats(elevated).maxFreshAbsolute).toBe(2);

    const overload = {};
    for (let i = 0; i < LEARNING_STOCK_OVERLOAD; i++) overload[`w${i}`] = learningCard();
    expect(learningStockStats(overload).level).toBe('overload');
    expect(learningStockStats(overload).maxFreshAbsolute).toBe(1);
  });

  it('counts Learned separately and does not put them in Learning', () => {
    const map = {
      a: learningCard(),
      b: learnedCard(),
    };
    const s = learningStockStats(map);
    expect(s.learning).toBe(1);
    expect(s.learned).toBe(1);
    expect(isMeaningLearned(map.b)).toBe(true);
  });
});

describe('maxFreshForSession', () => {
  it('caps at 1 when overloaded', () => {
    const stock = learningStockStats(
      Object.fromEntries(Array.from({ length: 90 }, (_, i) => [`w${i}`, learningCard()])),
    );
    expect(maxFreshForSession(12, stock)).toBe(1);
    expect(maxFreshForSession(80, stock)).toBe(1);
  });

  it('returns 0 for consolidateOnly', () => {
    const stock = learningStockStats({});
    expect(maxFreshForSession(12, stock, { consolidateOnly: true })).toBe(0);
  });

  it('respects newcomer caps when stricter than stock', () => {
    const stock = learningStockStats({}); // healthy
    expect(maxFreshForSession(12, stock, { isNewcomer: true, newcomerCap: 3 })).toBe(3);
  });

  it('post-path extra: newcomers and a full pipe get 0; healthy mature get ≤2', () => {
    const healthy = learningStockStats({});
    expect(maxFreshForSession(12, healthy, { postPathExtra: true, isNewcomer: true })).toBe(0);
    expect(maxFreshForSession(12, healthy, { postPathExtra: true })).toBe(2);

    const elevated = learningStockStats(
      Object.fromEntries(Array.from({ length: LEARNING_STOCK_ELEVATED }, (_, i) => [`w${i}`, learningCard()])),
    );
    expect(maxFreshForSession(12, elevated, { postPathExtra: true })).toBe(0);

    const almostElevated = learningStockStats(
      Object.fromEntries(Array.from({ length: LEARNING_STOCK_ELEVATED - 2 }, (_, i) => [`w${i}`, learningCard()])),
    );
    expect(almostElevated.level).toBe('healthy');
    expect(maxFreshForSession(12, almostElevated, { postPathExtra: true, sessionNewCount: 2 })).toBe(0);
    expect(maxFreshForSession(12, almostElevated, { postPathExtra: true, sessionNewCount: 1 })).toBe(2);
  });
});

describe('nearLearnedScore', () => {
  it('is 0 for learned or empty cards', () => {
    expect(nearLearnedScore(null)).toBe(0);
    expect(nearLearnedScore(learnedCard())).toBe(0);
  });
});

describe('pickPool stock gate', () => {
  it('injects almost no brand-new words when Learning stock is overloaded', () => {
    // Build a fat Learning srsMap from real HSK1 ids so pickPool can resolve words.
    const hsk1 = ALL_VOCAB.filter((v) => v.hsk === 1).slice(0, 120);
    expect(hsk1.length).toBeGreaterThanOrEqual(90);
    const srsMap = {};
    for (const w of hsk1.slice(0, 90)) srsMap[w.id] = learningCard();
    const pool = pickPool([1], srsMap, 12, null, false, null, null, false);
    const freshCount = pool.filter((c) => !srsMap[c.word?.id]).length;
    expect(freshCount).toBeLessThanOrEqual(1);
    expect(pool.length).toBeGreaterThan(0);
  });

  it('post-path extra: newcomer pool introduces no brand-new words', () => {
    try { localStorage.setItem('hanzi_words_studied', '4'); } catch { /* */ }
    const hsk1 = ALL_VOCAB.filter((v) => v.hsk === 1);
    const srsMap = {};
    for (const w of hsk1.slice(0, 4)) srsMap[w.id] = learningCard();
    const pool = pickPool([1], srsMap, 12, null, false, null, null, false, {
      postPathExtra: true,
    });
    expect(pool.filter((c) => !srsMap[c.word?.id]).length).toBe(0);
    expect(pool.length).toBeGreaterThan(0);
  });

  it('post-path extra: mature healthy pool introduces at most 2 new words', () => {
    const hsk1 = ALL_VOCAB.filter((v) => v.hsk === 1);
    expect(hsk1.length).toBeGreaterThan(30);
    const srsMap = {};
    for (const w of hsk1.slice(0, 20)) srsMap[w.id] = learningCard();
    const pool = pickPool([1], srsMap, 12, null, false, null, null, false, {
      postPathExtra: true,
    });
    expect(pool.filter((c) => !srsMap[c.word?.id]).length).toBeLessThanOrEqual(2);
    expect(pool.length).toBeGreaterThan(0);
  });

  it('post-path extra: elevated stock and session-new that hits elevated get 0 fresh', () => {
    const hsk1 = ALL_VOCAB.filter((v) => v.hsk === 1);
    const elevatedMap = {};
    for (const w of hsk1.slice(0, LEARNING_STOCK_ELEVATED)) elevatedMap[w.id] = learningCard();
    const elevatedPool = pickPool([1], elevatedMap, 12, null, false, null, null, false, {
      postPathExtra: true,
    });
    expect(elevatedPool.filter((c) => !elevatedMap[c.word?.id]).length).toBe(0);

    const almostMap = {};
    for (const w of hsk1.slice(0, LEARNING_STOCK_ELEVATED - 2)) almostMap[w.id] = learningCard();
    const afterTwo = pickPool([1], almostMap, 12, null, false, null, null, false, {
      postPathExtra: true,
      sessionNewCount: 2,
    });
    expect(afterTwo.filter((c) => !almostMap[c.word?.id]).length).toBe(0);
  });
});
