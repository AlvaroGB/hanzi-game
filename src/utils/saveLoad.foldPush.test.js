// After a read-merge-write push, the merged cloud copy is folded back into this
// device's local save, so it gains another device's progress without a reload.
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../firebase', () => ({
  auth: { currentUser: null },
  saveToCloud: vi.fn(() => Promise.resolve()),
  deleteCloudSave: vi.fn(() => Promise.resolve()),
  logEvent: vi.fn(() => Promise.resolve()),
}));

import {
  defaultStats, foldCloudPushResult, readLocalSaveData, saveGame, setActiveSaveScope,
} from './saveLoad.js';
import { resetCachedProgressEpoch, setCachedProgressEpoch } from './progressEpoch.js';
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

const card = (t) => ({ recall: { lastSeen: t, repetitions: 1, interval: 1, nextReview: t + 1 }, lastSeen: t });
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(() => {
  globalThis.localStorage = createStorage();
  globalThis.window = { dispatchEvent: vi.fn() };
  setActiveSaveScope({ uid: 'u1' });
  resetCachedProgressEpoch();
  auth.currentUser = { uid: 'u1' };
  vi.mocked(saveToCloud).mockReset();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

describe('fold the merged cloud copy back after a push', () => {
  it('saveGame folds another device\'s grade into local storage, keeping its own', async () => {
    vi.mocked(saveToCloud).mockImplementation((uid, data) => Promise.resolve({
      status: 'written',
      cloudContributed: true,
      merged: { ...data, srsMap: { ...data.srsMap, x_other: card(5_000) } },
    }));
    saveGame({ y_mine: card(6_000) }, defaultStats(), null);
    await flush();
    const local = readLocalSaveData();
    expect(local.srsMap.y_mine.recall.lastSeen).toBe(6_000);
    expect(local.srsMap.x_other.recall.lastSeen).toBe(5_000);
    expect(saveToCloud).toHaveBeenCalledTimes(1); // the fold never pushes again
  });

  it('never downgrades a local entry that is newer than the cloud copy', () => {
    saveGame({ m: card(9_000) }, defaultStats(), null);
    foldCloudPushResult('u1', { srsMap: { m: card(1_000) }, progressEpoch: 0, timestamp: 1 });
    expect(readLocalSaveData().srsMap.m.recall.lastSeen).toBe(9_000);
  });

  it('ignores a merged copy from an older epoch, or for another account', () => {
    saveGame({ m: card(9_000) }, defaultStats(), null);
    setCachedProgressEpoch(3);
    expect(foldCloudPushResult('u1', { srsMap: { old: card(1) }, progressEpoch: 1 })).toBe(false);
    expect(foldCloudPushResult('someone_else', { srsMap: { old: card(1) }, progressEpoch: 3 })).toBe(false);
    expect(readLocalSaveData().srsMap.old).toBeUndefined();
  });
});
