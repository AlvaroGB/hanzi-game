import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../firebase', () => ({
  auth: { currentUser: null },
  saveToCloud: vi.fn(() => Promise.resolve()),
  deleteCloudSave: vi.fn(() => Promise.resolve()),
}));

import {
  SAVE_KEY,
  canAdoptGuestSave,
  defaultStats,
  saveGame,
  loadGame,
  clearSave,
  resolveSignedInSave,
  LOCAL_SAVE_UPDATED_EVENT,
  setActiveSaveScope,
  getGuestSaveKey,
  getUserSaveKey,
  readScopedStorageItem,
  writeScopedStorageItem,
  mergeSrsMaps,
} from './saveLoad.js';
import { getLocalDateKey } from './hskGoalProgress.js';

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

  it('consumes the legacy shared save after migrating it to the first signed-in user', () => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      version: 7,
      srsMap: { legacy_word: { lastSeen: 3 } },
      stats: defaultStats(),
      grammarMap: {},
      hskLevels: null,
      timestamp: Date.now(),
    }));

    const firstUserSave = loadGame({ key: getUserSaveKey('user-1'), allowLegacy: true });
    const secondUserSave = loadGame({ key: getUserSaveKey('user-2'), allowLegacy: true });

    expect(firstUserSave?.srsMap.legacy_word).toBeDefined();
    expect(secondUserSave).toBeNull();
    expect(localStorage.getItem(SAVE_KEY)).toBeNull();
  });

  it('keeps scoped local metadata isolated per signed-in user', () => {
    writeScopedStorageItem('hanzi_user_role', 'teacher', { key: getUserSaveKey('user-a') });
    writeScopedStorageItem('hanzi_user_role', 'student', { key: getUserSaveKey('user-b') });

    expect(readScopedStorageItem('hanzi_user_role', { key: getUserSaveKey('user-a') })).toBe('teacher');
    expect(readScopedStorageItem('hanzi_user_role', { key: getUserSaveKey('user-b') })).toBe('student');
    expect(readScopedStorageItem('hanzi_user_role', { key: getGuestSaveKey() })).toBeNull();
  });

  it('prefers a studied cloud save over a newer blank local signed-in save', () => {
    const localSave = {
      version: 9,
      srsMap: {},
      stats: defaultStats(),
      grammarMap: {},
      hskLevels: [true, false, false],
      timestamp: 200,
    };
    const cloudSave = {
      version: 9,
      srsMap: { synced_word: { lastSeen: 3 } },
      stats: defaultStats(),
      grammarMap: {},
      hskLevels: [true, false, false],
      timestamp: 100,
    };

    expect(resolveSignedInSave({ localSave, cloudSave })).toEqual({
      resolvedSave: cloudSave,
      shouldCacheLocally: true,
      shouldSyncToCloud: false,
    });
  });

  it('prefers a studied local save over a newer blank cloud save', () => {
    const localSave = {
      version: 9,
      srsMap: { local_word: { lastSeen: 5 } },
      stats: defaultStats(),
      grammarMap: {},
      hskLevels: [true, false, false],
      timestamp: 100,
    };
    const cloudSave = {
      version: 9,
      srsMap: {},
      stats: defaultStats(),
      grammarMap: {},
      hskLevels: [true, false, false],
      timestamp: 200,
    };

    expect(resolveSignedInSave({ localSave, cloudSave })).toEqual({
      resolvedSave: localSave,
      shouldCacheLocally: false,
      shouldSyncToCloud: true,
    });
  });

  it('keeps newer save precedence when both signed-in saves already have study progress', () => {
    const localSave = {
      version: 9,
      srsMap: { local_word: { lastSeen: 5 } },
      stats: defaultStats(),
      grammarMap: {},
      hskLevels: [true, false, false],
      timestamp: 200,
    };
    const cloudSave = {
      version: 9,
      srsMap: { cloud_word: { lastSeen: 3 } },
      stats: defaultStats(),
      grammarMap: {},
      hskLevels: [true, false, false],
      timestamp: 100,
    };

    expect(resolveSignedInSave({ localSave, cloudSave })).toEqual({
      resolvedSave: localSave,
      shouldCacheLocally: false,
      shouldSyncToCloud: true,
    });
  });

  it('allows guest progress adoption after a reload when the guest save still has study history', () => {
    expect(canAdoptGuestSave({
      guestSave: {
        srsMap: { guest_word: { lastSeen: 4 } },
      },
      currentSrsMap: {},
    })).toBe(true);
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

  it('dispatches a save update event when local save data is cleared', () => {
    saveGame({ test_word: { lastSeen: 1 } }, defaultStats(), null);
    vi.mocked(window.dispatchEvent).mockClear();

    clearSave();

    expect(window.dispatchEvent).toHaveBeenCalledWith(
      expect.objectContaining({ type: LOCAL_SAVE_UPDATED_EVENT })
    );
    expect(loadGame({ key: getGuestSaveKey() })).toBeNull();
  });

  it('clears hskLevels when saveGame receives explicit null', () => {
    saveGame({ seed_word: { lastSeen: 1 } }, defaultStats(), [true, true, false]);
    saveGame({ seed_word: { lastSeen: 1 } }, undefined, null);

    const save = loadGame({ key: getGuestSaveKey() });

    expect(save?.hskLevels).toBeNull();
  });

  it('writes today into hskGoalHistory during save and load normalization', () => {
    const today = getLocalDateKey();

    saveGame({ stable_word: { repetitions: 6, interval: 6, easeFactor: 2.5, nextReview: 0, lastSeen: 1 } }, defaultStats(), null);

    const save = loadGame({ key: getGuestSaveKey() });

    expect(save?.hskGoalHistory?.[today]).toBeDefined();
    expect(save?.hskGoalHistory?.[today]?.total?.[1]).toBeGreaterThan(0);
  });
});

// Regression coverage for the "saveGame srsMap clobber": an async path (cloud
// settle / entitlement refresh) calling saveGame with a STALE in-memory srsMap
// must not drop words that per-card writes (markSeen / rateWord) already flushed
// to localStorage during the await. saveGame unions the incoming map against the
// current on-disk map, per id and per skill track.
describe('saveGame srsMap clobber guard', () => {
  const flat = (lastSeen) => ({ lastSeen });
  const multi = (overrides = {}) => ({
    recall: { interval: 0, repetitions: 0, easeFactor: 2.5, nextReview: 0, lastSeen: 0 },
    reading: { interval: 0, repetitions: 0, easeFactor: 2.5, nextReview: 0, lastSeen: 0 },
    listening: { interval: 0, repetitions: 0, easeFactor: 2.5, nextReview: 0, lastSeen: 0 },
    production: { interval: 0, repetitions: 0, easeFactor: 2.5, nextReview: 0, lastSeen: 0 },
    phonetics: { interval: 0, repetitions: 0, easeFactor: 2.5, nextReview: 0, lastSeen: 0 },
    writing: { interval: 0, repetitions: 0, easeFactor: 2.5, nextReview: 0, lastSeen: 0 },
    context: { isolationHits: 0, isolationMisses: 0, contextHits: 0, contextMisses: 0 },
    speed: { recall: null, reading: null, listening: null },
    confusedWith: {},
    lastSeen: 0,
    ...overrides,
  });

  beforeEach(() => {
    global.localStorage = createStorage();
    global.window = { dispatchEvent: vi.fn() };
    setActiveSaveScope({});
  });

  it('keeps a freshly-written disk word when a stale saveGame omits it', () => {
    // A per-card write lands first…
    saveGame({ fresh_word: flat(2) }, defaultStats(), null);
    // …then a stale async path saves a snapshot that never saw fresh_word.
    saveGame({ old_word: flat(1) }, defaultStats(), null);

    const save = loadGame({ key: getGuestSaveKey() });
    expect(save.srsMap.fresh_word).toBeDefined(); // not clobbered
    expect(save.srsMap.old_word).toBeDefined();   // still added
  });

  it('lets the incoming entry win on conflict when it is more recently touched', () => {
    saveGame({ w: flat(1) }, defaultStats(), null);
    saveGame({ w: flat(5) }, defaultStats(), null); // intentional update, newer
    expect(loadGame({ key: getGuestSaveKey() }).srsMap.w.lastSeen).toBe(5);
  });

  it('keeps the disk entry on conflict when it is newer than a stale incoming one', () => {
    saveGame({ w: flat(9) }, defaultStats(), null); // fresh per-card write
    saveGame({ w: flat(3) }, defaultStats(), null); // stale snapshot, older
    expect(loadGame({ key: getGuestSaveKey() }).srsMap.w.lastSeen).toBe(9);
  });

  it('unions at the skill-track level without losing a disk-only track', () => {
    // Disk has reading progress; the stale incoming map only knows recall.
    saveGame({ w: multi({ reading: { ...multi().reading, lastSeen: 5, repetitions: 2 }, lastSeen: 5 }) }, defaultStats(), null);
    saveGame({ w: multi({ recall: { ...multi().recall, lastSeen: 8, repetitions: 1 }, lastSeen: 8 }) }, defaultStats(), null);

    const entry = loadGame({ key: getGuestSaveKey() }).srsMap.w;
    expect(entry.reading.lastSeen).toBe(5); // disk-only track survives
    expect(entry.reading.repetitions).toBe(2);
    expect(entry.recall.lastSeen).toBe(8);  // incoming track applied
    expect(entry.lastSeen).toBe(8);         // rollup = max across tracks
  });

  it('does not union when the caller clears the map (sign-out / fresh onboarding)', () => {
    saveGame({ old_word: flat(1) }, defaultStats(), null);
    saveGame({}, defaultStats(), null); // deliberate replace, not extend
    expect(loadGame({ key: getGuestSaveKey() }).srsMap.old_word).toBeUndefined();
  });
});

describe('mergeSrsMaps keeps everCorrect sticky (monotonic studied funnel / Tea House gate)', () => {
  // A multi-entry that was answered correctly (everCorrect) on the OLDER side, then
  // lapsed on the NEWER side so its live reps are 0 again. A plain "newer wins"
  // merge would drop everCorrect and let the studied count / gate go backward.
  const multi = ({ everCorrect = false, lastSeen = 0, reps = 0 } = {}) => ({
    recall: { repetitions: reps, interval: 0, easeFactor: 2.5, nextReview: 0, lastSeen },
    reading: { repetitions: 0, interval: 0, easeFactor: 2.5, nextReview: 0, lastSeen: 0 },
    listening: { repetitions: 0, interval: 0, easeFactor: 2.5, nextReview: 0, lastSeen: 0 },
    production: { repetitions: 0, interval: 0, easeFactor: 2.5, nextReview: 0, lastSeen: 0 },
    phonetics: { repetitions: 0, interval: 0, easeFactor: 2.5, nextReview: 0, lastSeen: 0 },
    writing: { repetitions: 0, interval: 0, easeFactor: 2.5, nextReview: 0, lastSeen: 0 },
    everCorrect, lastSeen, confusedWith: {},
  });

  it('keeps everCorrect when only the older side has it', () => {
    const older = multi({ everCorrect: true, lastSeen: 5, reps: 3 });
    const newer = multi({ everCorrect: false, lastSeen: 9, reps: 0 }); // lapsed
    expect(mergeSrsMaps({ w: newer }, { w: older }).w.everCorrect).toBe(true);
    // order-independent
    expect(mergeSrsMaps({ w: older }, { w: newer }).w.everCorrect).toBe(true);
  });

  it('stays false when neither side was ever correct', () => {
    const a = multi({ everCorrect: false, lastSeen: 5 });
    const b = multi({ everCorrect: false, lastSeen: 9 });
    expect(mergeSrsMaps({ w: a }, { w: b }).w.everCorrect).not.toBe(true);
  });
});
