import { describe, it, expect, beforeEach } from 'vitest';
import { computeCoverage, referenceCoverage, studyNextSuggestions } from './charCoverage.js';
import { setCharStatus, clearCharLedgerForTests } from './charLedger.js';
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

    // Mark top 50 as learned
    for (const item of CHAR_LIST.slice(0, 50)) {
      setCharStatus(item.char, 'learned', { source: 'manual' });
    }
    const partial = computeCoverage({});
    expect(partial.learnedCount).toBe(50);
    expect(partial.tokenPct).toBeGreaterThan(0.1);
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
    for (const item of CHAR_LIST.slice(0, 20)) {
      setCharStatus(item.char, 'learned', { source: 'manual' });
    }
    const next = studyNextSuggestions({}, 3);
    expect(next.every((s) => s.rank > 20 || s.status !== 'learned')).toBe(true);
    expect(next[0].rank).toBeGreaterThan(20);
  });

  it('total character count is stable', () => {
    expect(CHAR_TOTAL).toBe(CHAR_LIST.length);
    expect(CHAR_TOTAL).toBeGreaterThan(800);
    expect(CHAR_TOTAL).toBeLessThan(1200);
  });
});
