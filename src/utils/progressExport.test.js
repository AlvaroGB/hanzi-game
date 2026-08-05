import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../firebase', () => ({
  auth: { currentUser: null },
  saveToCloud: vi.fn(() => Promise.resolve()),
  deleteCloudSave: vi.fn(() => Promise.resolve()),
}));

import {
  BACKUP_KIND,
  backupFileName,
  countStudiedWords,
  parseProgressBackup,
  backupOwnerMismatch,
  importProgressBackup,
  readResetHint,
  writeResetHint,
  clearResetHint,
} from './progressExport.js';
import { saveGame, loadGame, setActiveSaveScope } from './saveLoad.js';
import { resetCachedProgressEpoch, setCachedProgressEpoch } from './progressEpoch.js';

const createStorage = () => {
  const store = new Map();
  return {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => { store.set(key, String(value)); },
    removeItem: (key) => { store.delete(key); },
    clear: () => { store.clear(); },
    get length() { return store.size; },
    key: (i) => [...store.keys()][i] ?? null,
  };
};

const card = (lastSeen, everCorrect = false) => ({ lastSeen, everCorrect });

const backupOf = (srsMap, extra = {}) => ({
  kind: BACKUP_KIND,
  format: 1,
  exportedAt: '2026-08-05T10:00:00.000Z',
  ownerUid: null,
  progressEpoch: 0,
  save: { version: 11, srsMap, timestamp: 1000 },
  charLedger: null,
  sideProgress: null,
  ...extra,
});

beforeEach(() => {
  global.localStorage = createStorage();
  global.window = { dispatchEvent: vi.fn() };
  resetCachedProgressEpoch();
  setActiveSaveScope({});
});

describe('backupFileName', () => {
  it('is date-stamped in local time', () => {
    expect(backupFileName(new Date(2026, 7, 5))).toBe('hanzi-progress-2026-08-05.json');
    expect(backupFileName(new Date(2026, 0, 9))).toBe('hanzi-progress-2026-01-09.json');
  });
});

describe('countStudiedWords', () => {
  it('counts a meaning that was seen or ever answered correctly', () => {
    expect(countStudiedWords({
      a: card(5),
      b: card(0, true),          // phonetics-only rep: no rollup lastSeen
      c: card(0),                // never touched
      d: null,
    })).toBe(2);
  });

  it('is 0 for a missing map', () => {
    expect(countStudiedWords(null)).toBe(0);
  });
});

describe('parseProgressBackup', () => {
  it('reads a wrapper written by buildProgressBackup', () => {
    const parsed = parseProgressBackup(JSON.stringify(backupOf({ 好_good_adj: card(9, true) })));
    expect(parsed.studiedWords).toBe(1);
    expect(parsed.save.srsMap).toHaveProperty('好_good_adj');
  });

  it('accepts a bare save blob', () => {
    const parsed = parseProgressBackup(JSON.stringify({ version: 11, srsMap: { x: card(1) } }));
    expect(parsed.studiedWords).toBe(1);
  });

  it('rejects non-JSON and non-backup files', () => {
    expect(() => parseProgressBackup('not json at all')).toThrow(/valid JSON/);
    expect(() => parseProgressBackup(JSON.stringify({ hello: 'world' }))).toThrow(/Hanzi Samurai backup/);
    expect(() => parseProgressBackup(JSON.stringify([1, 2, 3]))).toThrow(/Hanzi Samurai backup/);
  });
});

describe('backupOwnerMismatch', () => {
  it('refuses another account\'s backup, allows own and unowned', () => {
    expect(backupOwnerMismatch({ ownerUid: 'u1' }, 'u2')).toBe(true);
    expect(backupOwnerMismatch({ ownerUid: 'u1' }, null)).toBe(true);
    expect(backupOwnerMismatch({ ownerUid: 'u1' }, 'u1')).toBe(false);
    expect(backupOwnerMismatch({ ownerUid: null }, 'u1')).toBe(false);
  });
});

describe('importProgressBackup', () => {
  it('merges instead of replacing — keeps progress made since the backup', () => {
    saveGame({ new_word: card(5000, true) }, undefined, undefined, {});

    const result = importProgressBackup(backupOf({ old_word: card(10, true) }));

    const after = loadGame();
    expect(Object.keys(after.srsMap).sort()).toEqual(['new_word', 'old_word']);
    expect(result.added).toBe(1);
    expect(result.total).toBe(2);
  });

  it('re-stamps the restored blob with the account\'s current epoch', () => {
    setCachedProgressEpoch(4); // account cleared since the backup was taken
    importProgressBackup(backupOf({ old_word: card(10, true) }, { progressEpoch: 1 }));
    expect(loadGame().progressEpoch).toBe(4);
    expect(loadGame().srsMap).toHaveProperty('old_word');
  });

  it('refuses a backup owned by a different account', () => {
    expect(() => importProgressBackup(
      backupOf({ w: card(1) }, { ownerUid: 'someone-else' }),
      { uid: 'me' },
    )).toThrow(/different account/);
  });
});

describe('reset hint', () => {
  it('round-trips the post-clear undo breadcrumb', () => {
    expect(readResetHint()).toBe(null);
    writeResetHint({ file: 'hanzi-progress-2026-08-05.json', words: 42 });
    expect(readResetHint()).toMatchObject({ file: 'hanzi-progress-2026-08-05.json', words: 42 });
    clearResetHint();
    expect(readResetHint()).toBe(null);
  });
});
