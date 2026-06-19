import { describe, it, expect, beforeEach } from 'vitest';
import STORIES from '../stories.json';
import { segmentSentence } from './segmentSentence.js';
import {
  collectNewlyUnlocked, getReleasedIds, seedUnlockedBaseline, UNLOCK_MIN_INTERVAL_MS,
} from './tales.js';

// In-memory localStorage (vitest runs in node).
beforeEach(() => {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
  };
});

// An srsMap in which every word of every tale has been studied → all tales are
// ELIGIBLE at once. The pacing is what we're testing, not eligibility.
function studyEverything() {
  const srs = {};
  for (const s of STORIES) {
    for (const line of s.sentences) {
      for (const tok of segmentSentence(line.zh)) {
        if (tok.type === 'word') for (const id of tok.vocabIds) srs[id] = { lastSeen: 1 };
      }
    }
  }
  return srs;
}

describe('tale unlock pacing', () => {
  it('releases at most one tale per interval (never a flood)', () => {
    const srs = studyEverything();
    const T0 = 1_000_000_000_000;

    // First check: exactly one tale, immediately (no prior release to gate on).
    const first = collectNewlyUnlocked(srs, { now: T0 });
    expect(first.length).toBe(1);
    expect(getReleasedIds().length).toBe(1);

    // Same instant, again: still within cooldown → nothing new.
    expect(collectNewlyUnlocked(srs, { now: T0 + 1000 })).toEqual([]);
    // Just before a full day: still nothing.
    expect(collectNewlyUnlocked(srs, { now: T0 + UNLOCK_MIN_INTERVAL_MS - 1 })).toEqual([]);
    expect(getReleasedIds().length).toBe(1);

    // One day later: exactly one more.
    const second = collectNewlyUnlocked(srs, { now: T0 + UNLOCK_MIN_INTERVAL_MS });
    expect(second.length).toBe(1);
    expect(second[0].id).not.toBe(first[0].id);
    expect(getReleasedIds().length).toBe(2);
  });

  it('over N days, never releases more than N tales total', () => {
    const srs = studyEverything();
    const T0 = 2_000_000_000_000;
    const DAYS = 5;
    let total = 0;
    for (let d = 0; d < DAYS; d++) {
      // Several checks within the same day must collectively yield ≤1.
      const dayStart = T0 + d * UNLOCK_MIN_INTERVAL_MS;
      let perDay = 0;
      for (const offset of [0, 1000, 3_600_000, UNLOCK_MIN_INTERVAL_MS - 1]) {
        perDay += collectNewlyUnlocked(srs, { now: dayStart + offset }).length;
      }
      expect(perDay).toBeLessThanOrEqual(1);
      total += perDay;
    }
    expect(total).toBe(DAYS);                 // one per day, paced
    expect(getReleasedIds().length).toBe(DAYS);
  });

  it('seedUnlockedBaseline releases all eligible tales silently and does NOT arm the cooldown', () => {
    const srs = studyEverything();
    // Baseline: everything eligible gets released at once, but returns [] (no toasts).
    seedUnlockedBaseline(srs);
    const releasedAfterSeed = getReleasedIds().length;
    expect(releasedAfterSeed).toBe(STORIES.length);
    // Nothing left pending → a follow-up check returns nothing regardless of time.
    expect(collectNewlyUnlocked(srs, { now: 5_000_000_000_000 })).toEqual([]);
  });

  it('the very first new release for a profile is immediate (not delayed a day)', () => {
    const srs = studyEverything();
    const released = collectNewlyUnlocked(srs, { now: 9_000_000_000_000 });
    expect(released.length).toBe(1); // no waiting for the first one
  });
});
