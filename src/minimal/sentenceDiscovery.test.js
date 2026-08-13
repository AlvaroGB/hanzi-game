import { describe, it, expect } from 'vitest';
import {
  sessionWantsDiscovery,
  buildSentenceDiscovery,
  DISCOVERY_COUNT,
} from './sentenceDiscovery.js';
import { VOCAB_BY_ID } from '../constants/vocabData.js';

describe('sessionWantsDiscovery', () => {
  it('is parked — never attaches a finale', () => {
    expect(sessionWantsDiscovery()).toBe(false);
    expect(sessionWantsDiscovery({ itemsStudied: 0 })).toBe(false);
    expect(sessionWantsDiscovery({ itemsStudied: 500 })).toBe(false);
  });
});

describe('buildSentenceDiscovery', () => {
  it('returns up to DISCOVERY_COUNT unique sentences from the pool', () => {
    const withExamples = Object.values(VOCAB_BY_ID)
      .filter((w) => w.hsk === 1 && w.hanzi?.length >= 1)
      .slice(0, 12);
    const pool = withExamples.map((word) => ({ word, mode: 'recall' }));
    const items = buildSentenceDiscovery(pool, new Set(withExamples.map((w) => w.id)));
    expect(items.length).toBeGreaterThan(0);
    expect(items.length).toBeLessThanOrEqual(DISCOVERY_COUNT);
    const zh = items.map((i) => i.zh);
    expect(new Set(zh).size).toBe(zh.length);
    for (const it of items) {
      expect(it.zh).toBeTruthy();
      expect(it.wordId).toBeTruthy();
    }
  });

  it('returns empty for an empty pool', () => {
    expect(buildSentenceDiscovery([], new Set())).toEqual([]);
  });
});
