import { describe, it, expect } from 'vitest';
import {
  sessionWantsDiscovery,
  buildSentenceDiscovery,
  DISCOVERY_COUNT,
} from './sentenceDiscovery.js';
import { VOCAB_BY_ID } from '../constants/vocabData.js';

describe('sessionWantsDiscovery', () => {
  it('is true for Smart Mix / daily defaults', () => {
    expect(sessionWantsDiscovery({})).toBe(true);
  });
  it('is false for focused or refresh sittings', () => {
    expect(sessionWantsDiscovery({ refreshOnly: true })).toBe(false);
    expect(sessionWantsDiscovery({ weakOnly: true })).toBe(false);
    expect(sessionWantsDiscovery({ wordId: 'x' })).toBe(false);
    expect(sessionWantsDiscovery({ focusSkill: 'reading' })).toBe(false);
    expect(sessionWantsDiscovery({ focusDrill: 'cloze' })).toBe(false);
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
