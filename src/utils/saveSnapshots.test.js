// ── Local rolling snapshot tests ────────────────────────────────────────────
// These run against the module's in-memory storage adapter, which is what it
// falls back to automatically wherever IndexedDB is unavailable (node, SSR,
// private browsing) — so the retention policy and the ownership rules are
// exercised through the same code path production uses.
import { beforeEach, describe, expect, it } from 'vitest';

import {
  SNAPSHOT_KEEP_RECENT,
  SNAPSHOT_MAX_AGE_MS,
  SNAPSHOT_MIN_INTERVAL_MS,
  __resetSnapshotStoreForTests,
  countSnapshotStudied,
  isOwnSnapshot,
  listProgressSnapshots,
  purgeProgressSnapshots,
  readProgressSnapshot,
  restoreProgressSnapshot,
  selectSnapshotIdsToDelete,
  selectOwnSnapshots,
  shouldTakeSnapshot,
  stampSnapshotSave,
  takeProgressSnapshot,
} from './saveSnapshots.js';

const studiedSave = (n, extra = {}) => ({
  srsMap: Object.fromEntries(
    Array.from({ length: n }, (_, i) => [`w${i}`, { lastSeen: 1000 + i }]),
  ),
  ...extra,
});

beforeEach(() => {
  __resetSnapshotStoreForTests();
});

describe('shouldTakeSnapshot', () => {
  it('never snapshots a zero-studied save, even when forced', () => {
    expect(shouldTakeSnapshot({ studied: 0, force: true })).toBe(false);
  });

  it('throttles to one per 6h', () => {
    const now = 10 * SNAPSHOT_MIN_INTERVAL_MS;
    expect(shouldTakeSnapshot({ studied: 5, lastCreatedAt: now - 60_000, now })).toBe(false);
    expect(shouldTakeSnapshot({ studied: 5, lastCreatedAt: now - SNAPSHOT_MIN_INTERVAL_MS, now })).toBe(true);
  });

  it('force bypasses the throttle (pre-clear / pre-sign-out capture)', () => {
    const now = 10 * SNAPSHOT_MIN_INTERVAL_MS;
    expect(shouldTakeSnapshot({ studied: 5, force: true, lastCreatedAt: now - 1, now })).toBe(true);
  });
});

describe('selectSnapshotIdsToDelete', () => {
  const rec = (id, daysAgo, studied, now) => ({ id, createdAt: now - daysAgo * 86400000, studied });

  it('keeps the newest 5 and drops older ones', () => {
    const now = Date.now();
    const records = Array.from({ length: 8 }, (_, i) => rec(`r${i}`, i, 100, now));
    const doomed = selectSnapshotIdsToDelete(records, now);
    expect(doomed.sort()).toEqual(['r5', 'r6', 'r7']);
  });

  it('always protects the all-time-max-studied record', () => {
    const now = Date.now();
    const records = [
      ...Array.from({ length: 5 }, (_, i) => rec(`new${i}`, i, 10, now)),
      rec('best', 30, 900, now),
    ];
    expect(selectSnapshotIdsToDelete(records, now)).not.toContain('best');
  });

  it('purges anything past the 60-day horizon', () => {
    const now = Date.now();
    const records = [
      rec('fresh', 0, 500, now),
      { id: 'ancient', createdAt: now - SNAPSHOT_MAX_AGE_MS - 1000, studied: 100 },
    ];
    expect(selectSnapshotIdsToDelete(records, now)).toEqual(['ancient']);
  });

  it('is a no-op below the keep window', () => {
    const now = Date.now();
    const records = Array.from({ length: SNAPSHOT_KEEP_RECENT }, (_, i) => rec(`r${i}`, i, 50, now));
    expect(selectSnapshotIdsToDelete(records, now)).toEqual([]);
  });
});

describe('ownership', () => {
  it('matches only the exact owner (guest snapshots are owner null)', () => {
    expect(isOwnSnapshot({ ownerUid: 'u1' }, 'u1')).toBe(true);
    expect(isOwnSnapshot({ ownerUid: 'u1' }, 'u2')).toBe(false);
    expect(isOwnSnapshot({ ownerUid: null }, null)).toBe(true);
    expect(isOwnSnapshot({ ownerUid: 'u1' }, null)).toBe(false);
    expect(isOwnSnapshot({ ownerUid: null }, 'u1')).toBe(false);
  });

  it('filters foreign snapshots out of a scope listing, newest first', () => {
    const records = [
      { id: 'a', ownerUid: 'u1', scope: 's', createdAt: 1 },
      { id: 'b', ownerUid: 'u2', scope: 's', createdAt: 2 },
      { id: 'c', ownerUid: 'u1', scope: 's', createdAt: 3 },
      { id: 'd', ownerUid: 'u1', scope: 'other', createdAt: 4 },
    ];
    expect(selectOwnSnapshots(records, { scope: 's', ownerUid: 'u1' }).map((r) => r.id))
      .toEqual(['c', 'a']);
  });
});

describe('takeProgressSnapshot', () => {
  it('stores a snapshot with its studied count and epoch', async () => {
    const record = await takeProgressSnapshot({
      save: studiedSave(30, { progressEpoch: 2 }),
      scope: 'save_user_u1',
      ownerUid: 'u1',
      reason: 'pre-clear',
      force: true,
    });
    expect(record).toMatchObject({ ownerUid: 'u1', scope: 'save_user_u1', studied: 30, epoch: 2 });
    const listed = await listProgressSnapshots({ scope: 'save_user_u1', ownerUid: 'u1' });
    expect(listed).toHaveLength(1);
    expect(listed[0]).not.toHaveProperty('save'); // summaries only
  });

  it('refuses an empty save', async () => {
    expect(await takeProgressSnapshot({ save: { srsMap: {} }, ownerUid: 'u1', force: true })).toBeNull();
    expect(await takeProgressSnapshot({ save: null, ownerUid: 'u1', force: true })).toBeNull();
  });

  it('honours the 6h throttle unless forced', async () => {
    const now = Date.now();
    await takeProgressSnapshot({ save: studiedSave(10), scope: 's', ownerUid: 'u1', now });
    expect(await takeProgressSnapshot({ save: studiedSave(11), scope: 's', ownerUid: 'u1', now: now + 1000 }))
      .toBeNull();
    expect(await takeProgressSnapshot({
      save: studiedSave(12), scope: 's', ownerUid: 'u1', now: now + 1000, force: true,
    })).not.toBeNull();
  });

  it('prunes to the keep window without touching another account', async () => {
    const t0 = Date.now();
    for (let i = 0; i < 8; i += 1) {
      await takeProgressSnapshot({
        save: studiedSave(10 + i), scope: 's', ownerUid: 'u1', force: true, now: t0 + i * 1000,
      });
    }
    await takeProgressSnapshot({ save: studiedSave(5), scope: 's', ownerUid: 'u2', force: true, now: t0 });

    const mine = await listProgressSnapshots({ scope: 's', ownerUid: 'u1' });
    // 5 newest + the all-time-best (which here IS one of the newest, so 5).
    expect(mine).toHaveLength(SNAPSHOT_KEEP_RECENT);
    expect(await listProgressSnapshots({ scope: 's', ownerUid: 'u2' })).toHaveLength(1);
  });
});

describe('restore', () => {
  it('never returns another account\'s snapshot', async () => {
    const rec = await takeProgressSnapshot({
      save: studiedSave(30), scope: 's', ownerUid: 'u1', force: true,
    });
    expect(await readProgressSnapshot(rec.id, { ownerUid: 'u2' })).toBeNull();
    expect(await restoreProgressSnapshot(rec.id, { ownerUid: 'u2', epoch: 1 })).toBeNull();
    expect(await readProgressSnapshot(rec.id, { ownerUid: 'u1' })).not.toBeNull();
  });

  it('stamps the restored blob with the current epoch, never lower', () => {
    const stamped = stampSnapshotSave({ srsMap: {}, progressEpoch: 1, _tombstone: true }, 4, { now: 999 });
    expect(stamped.progressEpoch).toBe(4);
    expect(stamped.timestamp).toBe(999);
    expect(stamped._tombstone).toBeUndefined();
    // A snapshot already above the account epoch keeps its own higher stamp.
    expect(stampSnapshotSave({ progressEpoch: 7 }, 4).progressEpoch).toBe(7);
  });

  it('restores the snapshot re-stamped for the current epoch', async () => {
    const rec = await takeProgressSnapshot({
      save: studiedSave(30, { progressEpoch: 1 }), scope: 's', ownerUid: 'u1', force: true,
    });
    const restored = await restoreProgressSnapshot(rec.id, { ownerUid: 'u1', epoch: 3 });
    expect(countSnapshotStudied(restored)).toBe(30);
    expect(restored.progressEpoch).toBe(3);
  });
});

describe('purgeProgressSnapshots', () => {
  it('removes only the named owner\'s history (account deletion)', async () => {
    await takeProgressSnapshot({ save: studiedSave(10), scope: 's', ownerUid: 'u1', force: true });
    await takeProgressSnapshot({ save: studiedSave(10), scope: 's', ownerUid: 'u2', force: true });
    expect(await purgeProgressSnapshots({ ownerUid: 'u1' })).toBe(1);
    expect(await listProgressSnapshots({ ownerUid: 'u1' })).toHaveLength(0);
    expect(await listProgressSnapshots({ ownerUid: 'u2' })).toHaveLength(1);
  });
});
