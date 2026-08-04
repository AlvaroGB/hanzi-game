/* @vitest-environment jsdom */
import { beforeEach, describe, expect, it } from 'vitest';
import { getRankRecords, noteRankProgress, topConfusedPairs } from './data.js';
import { DAILY_TIERS } from './dailyTiers.js';
import { ALL_VOCAB, VOCAB_BY_ID } from '../constants/vocabData.js';

beforeEach(() => {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
  };
});

describe('rank records', () => {
  it('starts empty', () => {
    expect(getRankRecords()).toEqual({
      bestIndex: -1,
      dragonDays: 0,
      lastDragonDate: null,
    });
  });

  it('raises bestIndex and does not count dragon for mid ranks', () => {
    const rec = noteRankProgress(1);
    expect(rec.bestIndex).toBe(1);
    expect(rec.dragonDays).toBe(0);
    expect(getRankRecords().bestIndex).toBe(1);
  });

  it('counts one dragon day per local calendar day at apex', () => {
    const apex = DAILY_TIERS.length - 1;
    // First apex of "today"
    expect(noteRankProgress(apex).dragonDays).toBe(1);
    // Same day again — still 1
    expect(noteRankProgress(apex).dragonDays).toBe(1);
    expect(getRankRecords().bestIndex).toBe(apex);
  });
});

describe('topConfusedPairs', () => {
  it('merges bidirectional confusedWith counts for real vocab ids', () => {
    const a = ALL_VOCAB[0];
    const b = ALL_VOCAB[1];
    expect(VOCAB_BY_ID[a.id]).toBeTruthy();
    expect(VOCAB_BY_ID[b.id]).toBeTruthy();
    const srsMap = {
      [a.id]: { confusedWith: { [b.id]: 2 } },
      [b.id]: { confusedWith: { [a.id]: 3 } },
    };
    const pairs = topConfusedPairs(srsMap, 5);
    expect(pairs).toHaveLength(1);
    expect(pairs[0].count).toBe(5);
    expect(new Set([pairs[0].idA, pairs[0].idB])).toEqual(new Set([a.id, b.id]));
  });

  it('returns empty for blank maps', () => {
    expect(topConfusedPairs(null)).toEqual([]);
    expect(topConfusedPairs({})).toEqual([]);
  });
});
