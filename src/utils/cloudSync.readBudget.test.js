// QUOTA GUARD: a typical session must stay within a tiny, bounded Firestore
// budget. Counts reads/writes against a mocked store (never real Firebase).
// If this fails, a change made saves or loads touch more documents — fix that,
// do not raise the budget without owner sign-off. See AGENTS.md "Firestore quota".
import { beforeEach, describe, expect, it } from 'vitest';
import { pushMergedSave } from './cloudPushMerge.js';
import { readCloudSaveIncremental, LEGACY_FULL_READ_MIN_MS } from './cloudIncrementalRead.js';
import { createCloudPushScheduler } from './cloudPushScheduler.js';
import {
  CLOUD_SAVE_SHARDS, shardId, shardRevKey, shardIndexForKey, REV_STAMP_KEY, SHARD_REVS_KEY,
} from './cloudSaveShards.js';

const M = 'saves/u1';
let docs; let reads; let writes;
const shardPath = (c, id) => `saves/u1/${c}/${id}`;
const merge = (prev, value) => {
  const next = { ...(prev || {}), ...value };
  if (value.entries) next.entries = { ...(prev?.entries || {}), ...value.entries };
  return next;
};
const store = {
  manifestRef: M,
  shardRef: shardPath,
  runTransaction: async (fn) => {
    const buf = [];
    const tx = {
      get: async (p) => { reads.push(p); return docs.has(p) ? structuredClone(docs.get(p)) : null; },
      set: (p, v, o) => buf.push([p, structuredClone(v), o]),
    };
    const out = await fn(tx);
    for (const [p, v, o] of buf) { writes.push(p); docs.set(p, o?.merge ? merge(docs.get(p), v) : v); }
    return out;
  },
};
// Mocked Firestore readers with the same counting.
const readers = () => ({
  readManifest: async () => { reads.push(M); return docs.has(M) ? structuredClone(docs.get(M)) : null; },
  readShard: async (c, i) => { const p = shardPath(c, shardId(i)); reads.push(p); return docs.has(p) ? structuredClone(docs.get(p)) : null; },
  readAllShards: async () => {
    const out = {};
    for (const d of CLOUD_SAVE_SHARDS) {
      for (let i = 0; i < d.count; i += 1) {
        const p = shardPath(d.collection, shardId(i));
        if (docs.has(p)) { reads.push(p); out[shardRevKey(d.collection, i)] = structuredClone(docs.get(p)); }
      }
    }
    return out;
  },
});

const skill = (t) => ({ lastSeen: t, repetitions: 1, interval: 1, nextReview: t + 86400000 });
const mkSave = (n, extra = {}, ts = 1_000) => ({
  version: 9, progressEpoch: 0, timestamp: ts, studiedHighWater: n,
  stats: { gamesPlayed: 1, timePlayed: 1 },
  srsMap: Object.fromEntries(Array.from({ length: n }, (_, i) => [`w${i}`, { recall: skill(ts), lastSeen: ts }])),
  ...extra,
});

// One "device": persistent cache entry + in-memory previous, like firebase.js.
const newDevice = () => ({ entry: null, previous: null });
const load = async (dev, opts = {}) => {
  reads.length = 0;
  const r = await readCloudSaveIncremental({ ...readers(), entry: dev.entry, ...opts });
  dev.entry = r.entry; dev.previous = r.save;
  return { ...r, count: reads.length };
};
const push = async (dev, data) => {
  reads.length = 0; writes.length = 0;
  const reconcile = dev.entry?.pendingBumps?.length
    ? { verifiedTimestamp: dev.entry.verifiedTimestamp, bumps: dev.entry.pendingBumps } : null;
  const r = await pushMergedSave({ data, previous: dev.previous, store, reconcile });
  dev.previous = r.merged;
  if (dev.entry && r.shardUpdates) {
    for (const u of r.shardUpdates) {
      const k = shardRevKey(u.collection, u.index);
      dev.entry.shards[k] = u.entries; if (u.rev) dev.entry.revs[k] = u.rev;
    }
    if (r.reconciled) {
      for (const k of dev.entry.pendingBumps) dev.entry.revs[k] = r.shardRevs[k];
      dev.entry.pendingBumps = [];
    }
  }
  return { ...r, reads: reads.length, writes: writes.length };
};
const grade = (save, id, t) => ({
  ...save, timestamp: t,
  srsMap: { ...save.srsMap, [id]: { recall: skill(t), lastSeen: t } },
});

beforeEach(() => { docs = new Map(); reads = []; writes = []; });

describe('Firestore read/write budget', () => {
  it('typical card save writes ONE shard + manifest, ≤3 reads / ≤2 writes', async () => {
    const A = newDevice();
    await push(A, mkSave(300)); // first push (migration-size, excluded from budget)
    await load(A);
    const r = await push(A, grade(A.previous, 'w7', 5_000));
    expect(r.reads).toBeLessThanOrEqual(3);
    expect(r.writes).toBeLessThanOrEqual(2);
  });

  it('a no-op save costs 0 reads and 0 writes', async () => {
    const A = newDevice();
    await push(A, mkSave(300));
    await load(A);
    const r = await push(A, { ...A.previous, timestamp: 9_999 });
    expect(r.reads + r.writes).toBe(0);
  });

  it('reload with a persistent cache and no cloud change reads only the manifest', async () => {
    const A = newDevice();
    await push(A, mkSave(300));
    const cold = await load(A); // cold device: full read is allowed ONCE
    expect(cold.reads.mode).toBe('full');
    expect(cold.count).toBeGreaterThan(1);
    for (let i = 0; i < 5; i += 1) {
      const warm = await load(A); // reload / focus / restart
      expect(warm.count).toBe(1);
      expect(warm.reads.mode).toBe('incremental');
    }
  });

  it('another device changing 2 shards costs manifest + 2 shard reads', async () => {
    const A = newDevice(); const B = newDevice();
    await push(A, mkSave(300));
    await load(A); await load(B);
    const ids = ['w1', 'w2', 'w3'];
    const distinct = new Set(ids.map((id) => shardIndexForKey(id, 128)));
    let s = B.previous;
    ids.forEach((id, i) => { s = grade(s, id, 7_000 + i); });
    await push(B, s);
    const r = await load(A);
    expect(r.count).toBe(1 + distinct.size);
    expect(r.save.srsMap.w1.lastSeen).toBe(7_000);
  });

  it('a 40-grade session through the scheduler is ONE push, ≤ a small read budget', async () => {
    const A = newDevice();
    await push(A, mkSave(300));
    await load(A);
    let now = 0; let fire = null; let total = { reads: 0, writes: 0 };
    const sched = createCloudPushScheduler({
      now: () => now,
      setTimer: (fn) => { fire = fn; return 1; },
      clearTimer: () => { fire = null; },
      push: async (_uid, data) => { const r = await push(A, data); total = { reads: r.reads, writes: r.writes }; return r; },
    });
    let s = A.previous; const ps = [];
    for (let i = 0; i < 40; i += 1) { now += 6_000; s = grade(s, `w${i}`, 10_000 + i); ps.push(sched.schedule('u1', s)); }
    fire(); await Promise.all(ps);
    expect(total.reads).toBeLessThanOrEqual(1 + 2 * 40 /* ≤40 distinct shards, 2 reads each */ + 1);
    expect(total.writes).toBeLessThanOrEqual(41);
    // …and versus the old per-card pushes: one push instead of 40.
  });

  it('old-client (rev-unaware) write: one bounded full read, then back to incremental', async () => {
    const A = newDevice();
    await push(A, mkSave(300));
    await load(A);
    // Old client: merge-sets a shard entry WITHOUT rev and rewrites manifest with a new timestamp.
    const id = 'w11'; const idx = shardIndexForKey(id, 128);
    docs.set(shardPath('srs', shardId(idx)), merge(docs.get(shardPath('srs', shardId(idx))), { entries: { [id]: { recall: skill(8_000), lastSeen: 8_000 } } }));
    docs.set(M, { ...docs.get(M), timestamp: 8_000 });
    expect(docs.get(M)[REV_STAMP_KEY]).not.toBe(8_000);
    A.entry.lastFullReadAt = Date.now() - LEGACY_FULL_READ_MIN_MS - 1; // long ago
    const r1 = await load(A);
    expect(r1.reads.mode).toBe('full');
    expect(r1.save.srsMap.w11.lastSeen).toBe(8_000);
    // Within the rate limit nothing re-reads everything, even if the old client writes again.
    docs.set(M, { ...docs.get(M), timestamp: 8_500 });
    const r2 = await load(A);
    expect(r2.reads.mode).toBe('cache-legacy');
    expect(r2.count).toBe(1);
    // Reconcile on the next push restores trusted revs → incremental again.
    await load(A, { legacyFullReadMinMs: 0 }); // (fresh full read records verifiedTimestamp)
    await push(A, grade(A.previous, 'w2', 9_000));
    expect(docs.get(M)[REV_STAMP_KEY]).toBe(docs.get(M).timestamp);
    const r3 = await load(A);
    expect(r3.reads.mode).toBe('incremental');
    expect(r3.count).toBe(1);
  });

  it('a progress-epoch change (real reset) is the other allowed full read', async () => {
    const A = newDevice();
    await push(A, mkSave(300));
    await load(A);
    docs.set(M, { ...docs.get(M), progressEpoch: 2 });
    const r = await load(A);
    expect(r.reads.mode).toBe('full');
  });

  it('manifest rev metadata never leaks into the loaded learner save', async () => {
    const A = newDevice();
    await push(A, mkSave(50));
    expect(docs.get(M)[SHARD_REVS_KEY]).toBeTruthy();
    const r = await load(A);
    expect(r.save[SHARD_REVS_KEY]).toBeUndefined();
    expect(r.save[REV_STAMP_KEY]).toBeUndefined();
  });
});
