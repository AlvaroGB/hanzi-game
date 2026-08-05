/* eslint-env node */
// ── Pre-clear save backup tests ─────────────────────────────────────────────
// The contract: clear-progress must never destroy study history without first
// copying it to saveBackups/{uid}_{epoch}, and a restore must come back stamped
// at the account's CURRENT epoch — otherwise the very fence that makes a clear
// stick would immediately discard the restored blob as pre-clear residue.
import { describe, expect, it } from 'vitest';

import {
  backupDocId,
  buildBackupDoc,
  countStudiedMeanings,
  pickBackup,
  saveHasStudiedProgress,
  sortBackupsNewestFirst,
  stampRestoredSave,
  summarizeBackup,
} from './saveBackups.js';

const richSave = (n = 30, extra = {}) => ({
  srsMap: Object.fromEntries(Array.from({ length: n }, (_, i) => [`w${i}`, { lastSeen: 500 + i }])),
  progressEpoch: 1,
  timestamp: 1000,
  ...extra,
});

describe('countStudiedMeanings', () => {
  it('counts only entries that have actually been seen', () => {
    expect(countStudiedMeanings({ a: { lastSeen: 5 }, b: { lastSeen: 0 }, c: null, d: 7 })).toBe(1);
    expect(countStudiedMeanings(null)).toBe(0);
    expect(countStudiedMeanings({})).toBe(0);
  });

  it('counts skill-shaped cards whose only lastSeen is nested', () => {
    expect(countStudiedMeanings({
      谢谢: { recall: { lastSeen: 10 }, writing: { lastSeen: 0 } },
      你: { recall: { lastSeen: 0 }, reading: { lastSeen: 0 } },
    })).toBe(1);
  });
});

describe('saveHasStudiedProgress', () => {
  it('is true only for a real save with study history', () => {
    expect(saveHasStudiedProgress(richSave())).toBe(true);
    expect(saveHasStudiedProgress({ srsMap: {} })).toBe(false);
    expect(saveHasStudiedProgress(null)).toBe(false);
  });

  it('refuses a tombstone, so a double-clear can\'t shadow the real backup', () => {
    expect(saveHasStudiedProgress({ _tombstone: true, srsMap: { a: { lastSeen: 1 } } })).toBe(false);
  });
});

describe('backupDocId', () => {
  it('keys one backup per account+epoch, making a retried clear idempotent', () => {
    expect(backupDocId('uid123', 2)).toBe('uid123_2');
    expect(backupDocId('uid123', undefined)).toBe('uid123_0');
  });
});

describe('buildBackupDoc', () => {
  it('records ownership, the epoch it belongs to, and the studied count', () => {
    const doc = buildBackupDoc({ uid: 'u1', epoch: 3, clearedAt: 777, save: richSave(4) });
    expect(doc).toMatchObject({ uid: 'u1', epoch: 3, clearedAt: 777, reason: 'clear-progress', studied: 4 });
    expect(Object.keys(doc.save.srsMap)).toHaveLength(4);
  });
});

describe('stampRestoredSave', () => {
  it('re-stamps to the account\'s current epoch (THE restore requirement)', () => {
    const restored = stampRestoredSave(richSave(2, { progressEpoch: 1 }), 5, { restoredAt: 4242 });
    expect(restored.progressEpoch).toBe(5);
    expect(restored.restoredFromEpoch).toBe(1);
    expect(restored.timestamp).toBe(4242);
    expect(restored.studiedHighWater).toBe(2);
  });

  it('never LOWERS an epoch the blob already carries', () => {
    expect(stampRestoredSave({ progressEpoch: 9, srsMap: {} }, 4).progressEpoch).toBe(9);
  });

  it('drops tombstone markers so the restored doc is a live save', () => {
    const restored = stampRestoredSave({ _tombstone: true, clearedAt: 1, srsMap: {} }, 2);
    expect(restored._tombstone).toBeUndefined();
    expect(restored.clearedAt).toBeUndefined();
  });

  it('preserves every other field of the blob', () => {
    const restored = stampRestoredSave(richSave(1, { yunFacts: ['likes tea'], hskLevels: [1, 2] }), 2);
    expect(restored.yunFacts).toEqual(['likes tea']);
    expect(restored.hskLevels).toEqual([1, 2]);
  });
});

describe('pickBackup', () => {
  const backups = [
    { epoch: 1, save: richSave(1) },
    { epoch: 3, save: richSave(3) },
    { epoch: 2, save: richSave(2) },
  ];

  it('defaults to the newest — "undo the most recent clear"', () => {
    expect(pickBackup(backups).epoch).toBe(3);
    expect(sortBackupsNewestFirst(backups).map((b) => b.epoch)).toEqual([3, 2, 1]);
  });

  it('honours an explicitly requested epoch', () => {
    expect(pickBackup(backups, 2).epoch).toBe(2);
    expect(pickBackup(backups, '1').epoch).toBe(1);
  });

  it('returns null for an unknown epoch or an empty list', () => {
    expect(pickBackup(backups, 99)).toBeNull();
    expect(pickBackup([], 1)).toBeNull();
    expect(pickBackup(undefined)).toBeNull();
  });
});

describe('summarizeBackup', () => {
  it('never leaks the blob to the client', () => {
    const summary = summarizeBackup('u1_2', buildBackupDoc({ uid: 'u1', epoch: 2, clearedAt: 9, save: richSave(6) }));
    expect(summary).toEqual({ id: 'u1_2', epoch: 2, clearedAt: 9, reason: 'clear-progress', studied: 6 });
  });

  it('recomputes a missing studied count from the blob', () => {
    expect(summarizeBackup('u1_1', { epoch: 1, save: richSave(3) }).studied).toBe(3);
  });
});
