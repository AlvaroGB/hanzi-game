import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../firebase', () => ({
  auth: { currentUser: null },
  saveToCloud: vi.fn(() => Promise.resolve()),
  deleteCloudSave: vi.fn(() => Promise.resolve()),
}));

import { getGuestSaveKey, getUserSaveKey, setActiveSaveScope } from './saveLoad.js';
import { addDailyMinutes, getDailyProgress, getStreak, updateStreak } from './streak.js';

const createStorage = () => {
  const store = new Map();
  return {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => { store.set(key, String(value)); },
    removeItem: (key) => { store.delete(key); },
    clear: () => { store.clear(); },
  };
};

describe('streak identity scoping', () => {
  beforeEach(() => {
    global.localStorage = createStorage();
    setActiveSaveScope({});
  });

  it('keeps streak and daily minutes isolated per save scope', () => {
    updateStreak({ key: getGuestSaveKey() });
    addDailyMinutes(7, { key: getGuestSaveKey() });

    updateStreak({ key: getUserSaveKey('user-1') });
    addDailyMinutes(3, { key: getUserSaveKey('user-1') });

    expect(getStreak({ key: getGuestSaveKey() }).count).toBe(1);
    expect(getDailyProgress({ key: getGuestSaveKey() }).minutes).toBe(7);
    expect(getStreak({ key: getUserSaveKey('user-1') }).count).toBe(1);
    expect(getDailyProgress({ key: getUserSaveKey('user-1') }).minutes).toBe(3);
  });
});
