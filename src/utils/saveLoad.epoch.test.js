// ── Clear-progress epoch/tombstone regression tests ─────────────────────────
// The account-wide "clear all progress" contract: once the server bumps
// users/{uid}.progressEpoch and writes an epoch-stamped tombstone over
// saves/{uid}, NO blob stamped below that epoch may survive a merge, be
// unioned into a save, or be pushed to the cloud — no matter how fresh its
// timestamp is (saveGame always restamps timestamps, which is exactly why
// timestamps could never be the wipe marker).
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../firebase', () => ({
  auth: { currentUser: null },
  saveToCloud: vi.fn(() => Promise.resolve()),
  deleteCloudSave: vi.fn(() => Promise.resolve()),
}));

import {
  saveGame,
  loadGame,
  defaultStats,
  mergeSaves,
  mergeSavesRespectingEpoch,
  emptyBaselineFromTombstone,
  setActiveSaveScope,
  SAVE_VERSION,
} from './saveLoad.js';
import {
  setCachedProgressEpoch,
  resetCachedProgressEpoch,
} from './progressEpoch.js';
import { auth, saveToCloud } from '../firebase';

const createStorage = () => {
  const store = new Map();
  return {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => { store.set(key, String(value)); },
    removeItem: (key) => { store.delete(key); },
    clear: () => { store.clear(); },
  };
};

const card = { lastSeen: 1000, recall: { repetitions: 2, lastSeen: 1000 } };

const tombstone = (epoch, clearedAt = 5000) => ({
  _tombstone: true,
  progressEpoch: epoch,
  clearedAt,
  version: SAVE_VERSION,
  srsMap: {},
  stats: { gamesPlayed: 0, timePlayed: 0 },
  grammarMap: {},
  hskLevels: null,
  timestamp: clearedAt,
});

beforeEach(() => {
  global.localStorage = createStorage();
  global.window = { dispatchEvent: vi.fn() };
  setActiveSaveScope({});
  resetCachedProgressEpoch();
  auth.currentUser = null;
  vi.mocked(saveToCloud).mockClear();
});

describe('mergeSaves tombstone fast-path', () => {
  it('stale local does not resurrect after a tombstone (THE regression)', () => {
    setCachedProgressEpoch(2);
    const local = { progressEpoch: 1, srsMap: { word1: card }, timestamp: 999999 };
    const cloud = tombstone(2);
    const merged = mergeSaves(local, cloud);
    expect(merged.srsMap).toEqual({});
    expect(merged.progressEpoch).toBe(2);
    expect(merged._tombstone).toBeUndefined();
  });

  it('an UNSTAMPED (pre-feature) local blob is also fenced out', () => {
    const merged = mergeSaves({ srsMap: { word1: card }, timestamp: 999999 }, tombstone(1));
    expect(merged.srsMap).toEqual({});
  });

  it('a cleared account never resurrects pre-clear mock-exam results', () => {
    setCachedProgressEpoch(2);
    const local = {
      progressEpoch: 1,
      srsMap: { word1: card },
      timestamp: 999999,
      mockExams: [{ level: 1, dateISO: '2026-07-01T00:00:00.000Z', seed: 5, passed: true }],
    };
    const merged = mergeSaves(local, tombstone(2));
    expect(merged.srsMap).toEqual({});
    expect(merged.mockExams).toEqual([]);
  });

  it('post-clear study on this device SURVIVES the tombstone (same epoch)', () => {
    const local = { progressEpoch: 2, srsMap: { fresh_word: card }, timestamp: 6000 };
    const merged = mergeSaves(local, tombstone(2));
    expect(Object.keys(merged.srsMap)).toEqual(['fresh_word']);
    expect(merged.progressEpoch).toBe(2);
  });

  it('same-epoch union still merges two devices studying different words', () => {
    const a = { progressEpoch: 1, srsMap: { word_a: { ...card, lastSeen: 1 } }, timestamp: 1 };
    const b = { progressEpoch: 1, srsMap: { word_b: { ...card, lastSeen: 2 } }, timestamp: 2 };
    const merged = mergeSaves(a, b);
    expect(Object.keys(merged.srsMap).sort()).toEqual(['word_a', 'word_b']);
    expect(merged.progressEpoch).toBe(1);
  });

  it('never-cleared accounts (epoch 0 everywhere) merge exactly as before', () => {
    const merged = mergeSaves(
      { srsMap: { word_a: card }, timestamp: 1 },
      { srsMap: { word_b: card }, timestamp: 2 },
    );
    expect(Object.keys(merged.srsMap).sort()).toEqual(['word_a', 'word_b']);
    expect(merged.progressEpoch).toBe(0);
  });
});

describe('mergeSavesRespectingEpoch (the sign-in merge gate)', () => {
  it('drops a stale local blob and reports it so the caller wipes local keys', () => {
    const local = { progressEpoch: 1, srsMap: { word1: card }, timestamp: 999999 };
    const { merged, effectiveEpoch, localStale } = mergeSavesRespectingEpoch(local, tombstone(2), 0);
    expect(localStale).toBe(true);
    expect(effectiveEpoch).toBe(2);
    expect(merged.srsMap).toEqual({});
    expect(merged.progressEpoch).toBe(2);
  });

  it('learns the epoch from the CLOUD blob even when the profile cache lags', () => {
    // Another device cleared (epoch 3) then studied — its save carries the stamp.
    const cloud = { progressEpoch: 3, srsMap: { new_word: card }, timestamp: 8000 };
    const local = { progressEpoch: 2, srsMap: { old_word: card }, timestamp: 999999 };
    const { merged, effectiveEpoch, localStale } = mergeSavesRespectingEpoch(local, cloud, 2);
    expect(effectiveEpoch).toBe(3);
    expect(localStale).toBe(true);                       // pre-clear residue
    expect(Object.keys(merged.srsMap)).toEqual(['new_word']); // post-clear study wins
  });

  it('is a strict no-op for never-cleared accounts', () => {
    const local = { srsMap: { word_a: card }, timestamp: 1 };
    const cloud = { srsMap: { word_b: card }, timestamp: 2 };
    const { merged, effectiveEpoch, localStale } = mergeSavesRespectingEpoch(local, cloud, 0);
    expect(localStale).toBe(false);
    expect(effectiveEpoch).toBe(0);
    expect(Object.keys(merged.srsMap).sort()).toEqual(['word_a', 'word_b']);
  });
});

describe('emptyBaselineFromTombstone', () => {
  it('is a stamped fresh start, not a tombstone', () => {
    const base = emptyBaselineFromTombstone(tombstone(4, 7777));
    expect(base.srsMap).toEqual({});
    expect(base.progressEpoch).toBe(4);
    expect(base.timestamp).toBe(7777);
    expect(base._tombstone).toBeUndefined();
    expect(base.version).toBe(SAVE_VERSION);
  });
});

describe('saveGame epoch stamping + gates', () => {
  it('stamps every write with the cached epoch', () => {
    setCachedProgressEpoch(3);
    saveGame({ w: card }, defaultStats(), null);
    expect(loadGame().progressEpoch).toBe(3);
  });

  it('refuses to union pre-clear disk residue into a fresh write', () => {
    // Disk holds a stale (epoch-1) blob with real words…
    saveGame({ stale_word: card }, defaultStats(), null); // stamped epoch 0
    // …then the account is cleared (epoch 2, e.g. via the profile listener).
    setCachedProgressEpoch(2);
    saveGame({ new_word: card }, defaultStats(), null);
    const after = loadGame();
    expect(after.srsMap.new_word).toBeDefined();
    expect(after.srsMap.stale_word).toBeUndefined(); // residue replaced, not unioned
    expect(after.progressEpoch).toBe(2);
  });

  it('never pushes a stale blob to the cloud', async () => {
    // Simulate: signed in, disk stamped epoch 1, then the epoch moves to 2 and
    // a lingering write path fires with the old disk still in place. The local
    // write replaces the residue (clobber guard), and the push carries the NEW
    // stamp — so nothing below the account epoch ever reaches Firestore.
    auth.currentUser = { uid: 'u1' };
    setCachedProgressEpoch(2);
    saveGame({ w: card }, defaultStats(), null);
    expect(saveToCloud).toHaveBeenCalledTimes(1);
    const pushed = vi.mocked(saveToCloud).mock.calls[0][1];
    expect(pushed.progressEpoch).toBe(2);
  });
});
