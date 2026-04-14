import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../firebase', () => ({
  auth: { currentUser: null },
  saveToCloud: vi.fn(() => Promise.resolve()),
  deleteCloudSave: vi.fn(() => Promise.resolve()),
}));

import {
  SAVE_KEY,
  defaultStats,
  saveGame,
  loadGame,
  LOCAL_SAVE_UPDATED_EVENT,
  setActiveSaveScope,
  getGuestSaveKey,
  getUserSaveKey,
} from './saveLoad.js';

const createStorage = () => {
  const store = new Map();
  return {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => { store.set(key, String(value)); },
    removeItem: (key) => { store.delete(key); },
    clear: () => { store.clear(); },
  };
};

describe('saveLoad identity scoping', () => {
  beforeEach(() => {
    global.localStorage = createStorage();
    global.window = {
      dispatchEvent: vi.fn(),
    };
    setActiveSaveScope({});
  });

  it('keeps guest and signed-in local saves isolated', () => {
    saveGame({ guest_word: { lastSeen: 1 } }, defaultStats(), null);

    setActiveSaveScope({ uid: 'user-1' });
    saveGame({ user_word: { lastSeen: 2 } }, defaultStats(), null);

    const guestSave = loadGame({ key: getGuestSaveKey() });
    const userSave = loadGame({ key: getUserSaveKey('user-1') });

    expect(guestSave.srsMap.guest_word).toBeDefined();
    expect(guestSave.srsMap.user_word).toBeUndefined();
    expect(userSave.srsMap.user_word).toBeDefined();
    expect(userSave.srsMap.guest_word).toBeUndefined();
  });

  it('does not let guest mode fall back to the legacy shared save key', () => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      version: 7,
      srsMap: { legacy_user_word: { lastSeen: 3 } },
      stats: defaultStats(),
      grammarMap: {},
      hskLevels: null,
      timestamp: Date.now(),
    }));

    const guestSave = loadGame({ key: getGuestSaveKey() });
    const userSave = loadGame({ key: getUserSaveKey('user-2'), allowLegacy: true });

    expect(guestSave).toBeNull();
    expect(userSave?.srsMap.legacy_user_word).toBeDefined();
  });

  it('recovers first smart session completion from substantial study history', () => {
    localStorage.setItem(getUserSaveKey('user-3'), JSON.stringify({
      version: 7,
      srsMap: Object.fromEntries(
        Array.from({ length: 10 }, (_, i) => [`word_${i}`, { lastSeen: i + 1 }])
      ),
      stats: defaultStats(),
      grammarMap: {},
      hskLevels: null,
      firstSmartTrainingCompleted: false,
      timestamp: Date.now(),
    }));

    const recovered = loadGame({ key: getUserSaveKey('user-3') });

    expect(recovered?.firstSmartTrainingCompleted).toBe(true);
  });

  it('dispatches a save update event when local save data changes', () => {
    saveGame({ test_word: { lastSeen: 1 } }, defaultStats(), null);

    expect(window.dispatchEvent).toHaveBeenCalledWith(
      expect.objectContaining({ type: LOCAL_SAVE_UPDATED_EVENT })
    );
  });
});
