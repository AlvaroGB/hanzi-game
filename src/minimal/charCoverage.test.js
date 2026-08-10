import { describe, it, expect, beforeEach } from 'vitest';
import { computeCoverage, referenceCoverage, studyNextSuggestions } from './charCoverage.js';
import { clearCharLedgerForTests } from './charLedger.js';
import { CHAR_LIST, CHAR_TOTAL, COVERAGE_CURVE } from '../constants/charFrequency.js';

// In-memory localStorage (vitest node env has none).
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

describe('charCoverage', () => {
  const masteredCard = () => ({
    everCorrect: true,
    recall: { repetitions: 8, lastSeen: 1 },
    reading: { repetitions: 7, lastSeen: 1 },
    listening: { repetitions: 7, lastSeen: 1 },
  });

  it('referenceCoverage matches curve at top-k', () => {
    const r = referenceCoverage(100);
    expect(r.k).toBe(100);
    expect(r.tokenPct).toBe(COVERAGE_CURVE[100]);
    expect(r.tokenPct).toBeGreaterThan(0.2);
    expect(r.tokenPct).toBeLessThan(0.5);
  });

  it('coverage rises as learned set grows', () => {
    const empty = computeCoverage({});
    expect(empty.tokenPct).toBe(0);
    expect(empty.learnedCount).toBe(0);

    // Green derives only from the mastered standalone SRS cards.
    const srsMap = {};
    const mastered = CHAR_LIST.filter((item) => item.singleIds?.length).slice(0, 50);
    for (const item of mastered) srsMap[item.singleIds[0]] = masteredCard();
    const partial = computeCoverage(srsMap);
    expect(partial.learnedCount).toBe(mastered.length);
    expect(partial.tokenPct).toBeGreaterThan(0.1);
  });

  it('tracks Learning text coverage separately from Learned coverage', () => {
    const item = CHAR_LIST[0];
    const coverage = computeCoverage({}, new Map([[item.char, 'learning']]));
    expect(coverage.tokenPct).toBe(0);
    expect(coverage.learningCount).toBe(1);
    expect(coverage.learningTokenPct).toBeGreaterThan(0);
  });

  it('studyNext prefers high-frequency unknowns with study cards', () => {
    const next = studyNextSuggestions({}, 3);
    expect(next.length).toBe(3);
    // First should be very high rank
    expect(next[0].rank).toBeLessThanOrEqual(10);
    // Prefer actionable
    expect(next[0].singleIds.length + next[1].singleIds.length).toBeGreaterThan(0);
  });

  it('studyNext skips learned', () => {
    const first = studyNextSuggestions({}, 1)[0];
    expect(first?.singleIds?.length).toBeGreaterThan(0);
    const next = studyNextSuggestions({ [first.singleIds[0]]: masteredCard() }, 3);
    expect(next.every((s) => s.char !== first.char)).toBe(true);
  });

  it('total character count is stable', () => {
    expect(CHAR_TOTAL).toBe(CHAR_LIST.length);
    expect(CHAR_TOTAL).toBeGreaterThan(800);
    expect(CHAR_TOTAL).toBeLessThan(1200);
  });
});
