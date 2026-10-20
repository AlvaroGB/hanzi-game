import { beforeEach, describe, expect, it } from 'vitest';
import { pushMergedSave } from './cloudPushMerge.js';
import {
  CLOUD_SAVE_SHARDS,
  hydrateSaveFromCloudShards,
  shardId,
  shardIndexForKey,
} from './cloudSaveShards.js';

const MANIFEST = 'saves/u1';

/** @type {Map<string, object>} */
let docs;
/** Applied writes only — a stale-epoch push must leave this unchanged. */
let writes;
let txCount;
let store;

const shardRef = (collection, id) => `saves/u1/${collection}/${id}`;

const applyMerge = (prev, value) => {
  const next = { ...(prev || {}) };
  for (const [key, val] of Object.entries(value)) {
    if (key === 'entries' && val && typeof val === 'object' && !Array.isArray(val)) {
      // Per-key merge: sibling entry ids stay; never delete a key the writer omitted.
      next.entries = { ...(prev?.entries || {}) };
      for (const [id, entry] of Object.entries(val)) next.entries[id] = entry;
    } else {
      next[key] = val;
    }
  }
  return next;
};

const createStore = () => ({
  manifestRef: MANIFEST,
  shardRef,
  runTransaction: async (fn) => {
    txCount += 1;
    const buffered = [];
    const tx = {
      get: async (path) => {
        const cur = docs.get(path);
        return cur == null ? null : structuredClone(cur);
      },
      set: (path, value, opts) => {
        buffered.push({ path, value: structuredClone(value), opts: opts || {} });
      },
    };
    const result = await fn(tx);
    for (const op of buffered) {
      writes.push(op);
      docs.set(op.path, op.opts.merge ? applyMerge(docs.get(op.path), op.value) : op.value);
    }
    return result;
  },
});

const cloudSave = () => {
  const manifest = docs.get(MANIFEST);
  if (!manifest) return null;
  const shardGroups = {};
  for (const descriptor of CLOUD_SAVE_SHARDS) {
    const parts = [];
    for (let i = 0; i < descriptor.count; i += 1) {
      const doc = docs.get(shardRef(descriptor.collection, shardId(i)));
      if (doc?.entries) parts.push(doc.entries);
    }
    shardGroups[descriptor.collection] = parts;
  }
  return hydrateSaveFromCloudShards(structuredClone(manifest), shardGroups);
};

const mark = () => {
  const save = cloudSave();
  return {
    keys: save?.srsMap ? Object.keys(save.srsMap).length : 0,
    studiedHighWater: Number(save?.studiedHighWater) || 0,
  };
};

const skill = (lastSeen, repetitions, interval) => ({
  lastSeen,
  repetitions,
  interval,
  nextReview: lastSeen + interval * 86400000,
});

const card = (recall, reading) => ({
  recall,
  reading,
  lastSeen: Math.max(recall.lastSeen, reading.lastSeen),
});

const save = (overrides = {}) => ({
  version: 9,
  progressEpoch: 1,
  timestamp: 1_700_000_000_000,
  studiedHighWater: 1,
  stats: { gamesPlayed: 0, timePlayed: 0 },
  srsMap: {},
  ...overrides,
});

const device = () => ({ previous: null });

const push = async (dev, data) => {
  const result = await pushMergedSave({ data, previous: dev.previous, store });
  if (result.status === 'written') dev.previous = result.merged;
  return result;
};

describe('pushMergedSave', () => {
  beforeEach(() => {
    docs = new Map();
    writes = [];
    txCount = 0;
    store = createStore();
  });

  it('unions disjoint grades from a stale second device', async () => {
    const t1 = 1_000;
    const t2 = 2_000;
    const aRecall = skill(t1, 2, 3);
    const A = device();
    const B = device();
    const beforeA = mark();
    await push(A, save({
      timestamp: t1,
      studiedHighWater: 4,
      srsMap: { x_test: card(aRecall, skill(t1, 2, 3)) },
    }));
    const afterA = mark();
    expect(afterA.keys).toBeGreaterThanOrEqual(beforeA.keys);
    expect(afterA.studiedHighWater).toBeGreaterThanOrEqual(beforeA.studiedHighWater);

    // B never saw A's push: previous stays the empty pre-A cloud.
    const beforeB = mark();
    const result = await push(B, save({
      timestamp: t2,
      studiedHighWater: 2,
      srsMap: { y_test: card(skill(t2, 1, 1), skill(t2, 1, 1)) },
    }));
    const cloud = cloudSave();
    expect(result.cloudContributed).toBe(true);
    expect(result.merged.srsMap.x_test.recall.lastSeen).toBe(t1);
    expect(cloud.srsMap.x_test.recall.lastSeen).toBe(t1);
    expect(cloud.srsMap.y_test.recall.lastSeen).toBe(t2);
    expect(Object.keys(cloud.srsMap).length).toBeGreaterThanOrEqual(beforeB.keys);
    expect(cloud.studiedHighWater).toBeGreaterThanOrEqual(beforeB.studiedHighWater);
    expect(cloud.studiedHighWater).toBe(4);
  });

  it('keeps the newer skill track per field when the same meaning conflicts', async () => {
    const [t1, t2, t3, t4] = [1_000, 2_000, 3_000, 4_000];
    const aRecall = skill(t3, 4, 8);
    const aReading = skill(t1, 2, 4);
    const bRecall = skill(t2, 1, 1);
    const bReading = skill(t4, 5, 10);
    const A = device();
    const B = device();
    await push(A, save({
      timestamp: t3,
      studiedHighWater: 1,
      srsMap: { m_test: card(aRecall, aReading) },
    }));
    B.previous = null;
    await push(B, save({
      timestamp: t4,
      studiedHighWater: 1,
      srsMap: { m_test: card(bRecall, bReading) },
    }));
    const m = cloudSave().srsMap.m_test;
    expect(m.recall).toEqual(aRecall);
    expect(m.reading).toEqual(bReading);
    expect(m.lastSeen).toBe(Math.max(t1, t2, t3, t4));
  });

  it('a stale device with an OLD cloud snapshot cannot downgrade newer grades (the original bug)', async () => {
    // Both devices loaded the same cloud copy S, where m_test was graded at t1.
    const [t1, t2, t3] = [1_000, 2_000, 3_000];
    const A = device();
    await push(A, save({ timestamp: t1, srsMap: { m_test: card(skill(t1, 1, 1), skill(t1, 1, 1)) } }));
    const S = cloudSave();
    const B = { previous: structuredClone(S) };
    A.previous = structuredClone(S);
    // A grades recall at t3 and pushes first.
    await push(A, { ...structuredClone(S), timestamp: t3,
      srsMap: { m_test: card(skill(t3, 2, 3), skill(t1, 1, 1)) } });
    // B never saw that; it grades reading at t2 and pushes its whole stale entry.
    const result = await push(B, { ...structuredClone(S), timestamp: t2,
      srsMap: { m_test: card(skill(t1, 1, 1), skill(t2, 2, 2)) } });
    const m = cloudSave().srsMap.m_test;
    expect(m.recall.lastSeen).toBe(t3); // A's newer recall survived B's push
    expect(m.reading.lastSeen).toBe(t2); // B's new reading grade landed too
    // B learns about A's grade from the push itself, with no reload.
    expect(result.cloudContributed).toBe(true);
    expect(result.merged.srsMap.m_test.recall.lastSeen).toBe(t3);
  });

  it('drops a pre-clear push and accepts study at the new epoch', async () => {
    const tombstone = {
      _tombstone: true,
      progressEpoch: 2,
      srsMap: {},
      timestamp: 50,
      version: 9,
      studiedHighWater: 0,
      stats: { gamesPlayed: 0, timePlayed: 0 },
    };
    docs.set(MANIFEST, structuredClone(tombstone));
    const B = device();
    const writesBefore = writes.length;
    const stale = await push(B, save({
      progressEpoch: 1,
      timestamp: 80,
      studiedHighWater: 9,
      srsMap: { x_test: card(skill(80, 1, 1), skill(80, 1, 1)) },
    }));
    expect(stale).toEqual({ status: 'stale-epoch' });
    expect(writes.length).toBe(writesBefore);
    expect(docs.get(MANIFEST)).toEqual(tombstone);
    expect([...docs.keys()].filter((path) => path !== MANIFEST)).toEqual([]);

    const written = await push(B, save({
      progressEpoch: 2,
      timestamp: 90,
      studiedHighWater: 1,
      srsMap: { y_test: card(skill(90, 1, 1), skill(90, 1, 1)) },
    }));
    expect(written.status).toBe('written');
    const manifest = docs.get(MANIFEST);
    expect(manifest._tombstone).toBeUndefined();
    expect(manifest.progressEpoch).toBe(2);
    const cloud = cloudSave();
    expect(cloud.srsMap.y_test.recall.lastSeen).toBe(90);
    expect(cloud.srsMap.x_test).toBeUndefined();
  });

  it('merges manifest counters, streak, and levels without putting srsMap back', async () => {
    const A = device();
    const B = device();
    await push(A, save({
      progressEpoch: 3,
      timestamp: 10,
      studiedHighWater: 6,
      stats: { gamesPlayed: 10, timePlayed: 500 },
      sideProgress: { streak: { count: 7, lastStudyDate: '2026-10-19' } },
      hskLevels: [1],
    }));
    const epochBefore = docs.get(MANIFEST).progressEpoch;
    B.previous = null;
    await push(B, save({
      progressEpoch: 3,
      timestamp: 20,
      studiedHighWater: 11,
      stats: { gamesPlayed: 3, timePlayed: 900 },
      sideProgress: { streak: { count: 2, lastStudyDate: '2026-10-20' } },
      hskLevels: [2],
    }));
    const manifest = docs.get(MANIFEST);
    expect(manifest.stats).toEqual({ gamesPlayed: 10, timePlayed: 900 });
    expect(manifest.sideProgress.streak.count).toBe(7);
    expect(manifest.hskLevels).toEqual([1, 2]);
    expect(manifest.storageFormat).toBe('sharded-v1');
    expect(manifest.srsMap).toBeUndefined();
    expect(manifest.progressEpoch).toBeGreaterThanOrEqual(epochBefore);
    expect(manifest.progressEpoch).toBe(3);
    expect(manifest.studiedHighWater).toBe(11);
  });

  it('rewrites only the dirty SRS shard plus the manifest', async () => {
    const A = device();
    await push(A, save({
      timestamp: 500,
      studiedHighWater: 2,
      srsMap: {
        x_test: card(skill(500, 1, 1), skill(500, 1, 1)),
        y_test: card(skill(400, 1, 1), skill(400, 1, 1)),
      },
    }));
    const previous = cloudSave();
    const data = structuredClone(previous);
    data.timestamp = previous.timestamp + 5;
    data.srsMap.x_test = card(skill(800, 3, 5), skill(500, 1, 1));
    const txBefore = txCount;
    const writeBefore = writes.length;
    await pushMergedSave({ data, previous, store });
    expect(txCount - txBefore).toBe(2);
    const shardWrites = writes.slice(writeBefore).filter((op) => op.path !== MANIFEST);
    expect(shardWrites.length).toBeGreaterThan(0);
    for (const op of shardWrites) {
      expect(op.opts).toEqual({ merge: true });
      expect(Object.keys(op.value.entries).length).toBeGreaterThan(0);
    }
  });

  it('migrates a legacy inline srsMap entry into its shard', async () => {
    const lRecall = skill(70, 2, 2);
    docs.set(MANIFEST, {
      version: 9,
      progressEpoch: 1,
      timestamp: 70,
      studiedHighWater: 1,
      stats: { gamesPlayed: 1, timePlayed: 10 },
      srsMap: { l_test: card(lRecall, skill(70, 2, 2)) },
    });
    const dev = device();
    await push(dev, save({
      timestamp: 80,
      studiedHighWater: 1,
      srsMap: { y_test: card(skill(80, 1, 1), skill(80, 1, 1)) },
    }));
    const index = shardIndexForKey('l_test', 128);
    const shard = docs.get(shardRef('srs', shardId(index)));
    expect(shard.entries.l_test.recall).toEqual(lRecall);
  });
});
