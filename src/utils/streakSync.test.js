// Regression: the streak must actually reach the cloud save, and per-account
// stats must not bleed between accounts on a shared device.
//
// streak.js writes the streak/daily-minutes to a SCOPED key
// (`hanziSamurai_streak__<saveKey>`) and deletes the bare key, but
// collectSideProgress() read only bare keys — so after the very first
// updateStreak() the streak stopped being collected and never uploaded.
// Conversely the heatmap + daily word count were written BARE (unscoped), so
// they were collected fine but leaked across accounts on one device.

import { describe, it, expect, beforeEach } from 'vitest';
import { setActiveSaveScope } from './saveLoad.js';
import { updateStreak, getStreak, incrementDailyWordCount, getDailyWordProgress, getStudyActivity } from './streak.js';
import { collectSideProgress } from './progressSideStores.js';

beforeEach(() => {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
    get length() { return store.size; },
    key: (i) => [...store.keys()][i] ?? null,
  };
  setActiveSaveScope({ uid: null });
});

describe('streak reaches the cloud save', () => {
  it('collectSideProgress picks up a streak written to the scoped key', () => {
    const updated = updateStreak();
    expect(updated.count).toBe(1);
    // The streak is really in storage…
    expect(getStreak().count).toBe(1);
    // …so the cloud bag must carry it.
    const bag = collectSideProgress();
    expect(bag.streak).toBeTruthy();
    expect(bag.streak.count).toBe(1);
  });
});

describe('per-account stat isolation on a shared device', () => {
  it('the heatmap and daily word count do not bleed between accounts', () => {
    setActiveSaveScope({ uid: 'user-a' });
    incrementDailyWordCount(7);
    expect(getDailyWordProgress().count).toBe(7);
    expect(Object.values(getStudyActivity()).reduce((s, n) => s + n, 0)).toBe(7);

    setActiveSaveScope({ uid: 'user-b' });
    expect(getDailyWordProgress().count).toBe(0);
    expect(Object.values(getStudyActivity()).reduce((s, n) => s + n, 0)).toBe(0);

    // Switching back restores account A's numbers.
    setActiveSaveScope({ uid: 'user-a' });
    expect(getDailyWordProgress().count).toBe(7);
  });

  it('the streak stays isolated per account too', () => {
    setActiveSaveScope({ uid: 'user-a' });
    updateStreak();
    expect(getStreak().count).toBe(1);

    setActiveSaveScope({ uid: 'user-b' });
    expect(getStreak().count).toBe(0);
  });
});
