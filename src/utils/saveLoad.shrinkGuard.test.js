// ── saveGame ↔ shrink-guard integration ─────────────────────────────────────
// The exact loss shape this prevents: a signed-in browser holding a collapsed or
// empty save calls saveGame, and saveToCloud (a setDoc, i.e. a whole-document
// REPLACE) overwrites the account's rich cloud save. localStorage must still be
// written in that case — the device keeps working, only the doomed upload is
// dropped — and a genuine post-clear write must still sync.
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../firebase', () => ({
  auth: { currentUser: null },
  saveToCloud: vi.fn(() => Promise.resolve()),
  deleteCloudSave: vi.fn(() => Promise.resolve()),
  logEvent: vi.fn(() => Promise.resolve()),
}));

import { defaultStats, loadGame, saveGame, setActiveSaveScope } from './saveLoad.js';
import { readProgressMark } from './progressGuard.js';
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

// A save with `n` studied words. Distinct lastSeen values keep the srsMap merge
// deterministic; every entry counts as studied (lastSeen > 0).
const srsMapOf = (n, base = 0) => Object.fromEntries(
  Array.from({ length: n }, (_, i) => [`word_${base + i}`, { lastSeen: 1000 + i }]),
);

beforeEach(() => {
  global.localStorage = createStorage();
  global.window = { dispatchEvent: vi.fn() };
  setActiveSaveScope({ uid: 'u1' });
  resetCachedProgressEpoch();
  auth.currentUser = { uid: 'u1' };
  vi.mocked(saveToCloud).mockClear();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

describe('saveGame cloud shrink guard', () => {
  it('records a high-water mark from a healthy save', () => {
    saveGame(srsMapOf(60), defaultStats(), null);
    expect(saveToCloud).toHaveBeenCalledTimes(1);
    expect(readProgressMark('hanziSamurai_save_user_u1').studied).toBe(60);
  });

  it('refuses to push an EMPTY save over a rich one (THE regression)', () => {
    saveGame(srsMapOf(60), defaultStats(), null);
    vi.mocked(saveToCloud).mockClear();
    // Wipe the local blob to simulate a device that booted with a blank slate,
    // then let a stray save fire with nothing studied.
    localStorage.removeItem('hanziSamurai_save_user_u1');

    const saved = saveGame({}, defaultStats(), null);

    expect(saveToCloud).not.toHaveBeenCalled();
    expect(saved.srsMap).toEqual({});                 // local write still happened
    expect(loadGame({ key: 'hanziSamurai_save_user_u1' })).not.toBeNull();
  });

  it('refuses a collapsed (non-empty) save', () => {
    saveGame(srsMapOf(200), defaultStats(), null);
    vi.mocked(saveToCloud).mockClear();
    localStorage.removeItem('hanziSamurai_save_user_u1');

    saveGame(srsMapOf(5, 500), defaultStats(), null);

    expect(saveToCloud).not.toHaveBeenCalled();
  });

  it('still pushes the post-clear empty save (epoch advanced)', () => {
    saveGame(srsMapOf(60), defaultStats(), null);
    vi.mocked(saveToCloud).mockClear();
    localStorage.removeItem('hanziSamurai_save_user_u1');
    setCachedProgressEpoch(1); // the server bumped the epoch — a real clear

    saveGame({}, defaultStats(), null);

    expect(saveToCloud).toHaveBeenCalledTimes(1);
    expect(vi.mocked(saveToCloud).mock.calls[0][1].progressEpoch).toBe(1);
  });

  it('is a no-op for a fresh account with no mark yet', () => {
    saveGame({}, defaultStats(), null);
    expect(saveToCloud).toHaveBeenCalledTimes(1);
  });

  it('keeps growing normally — every healthy push syncs', () => {
    saveGame(srsMapOf(30), defaultStats(), null);
    saveGame(srsMapOf(60), defaultStats(), null);
    saveGame(srsMapOf(90), defaultStats(), null);
    expect(saveToCloud).toHaveBeenCalledTimes(3);
    expect(readProgressMark('hanziSamurai_save_user_u1').studied).toBe(90);
  });

  it('embeds the high-water mark on the blob for post-hoc diagnosis', () => {
    saveGame(srsMapOf(40), defaultStats(), null);
    const pushed = vi.mocked(saveToCloud).mock.calls[0][1];
    expect(pushed.studiedHighWater).toBe(40);
    expect(pushed.studiedHighWaterEpoch).toBe(0);
  });

  it('does not gate guests (no cloud push at all)', () => {
    auth.currentUser = null;
    setActiveSaveScope({});
    saveGame(srsMapOf(10), defaultStats(), null);
    expect(saveToCloud).not.toHaveBeenCalled();
  });
});
