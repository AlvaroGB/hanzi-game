/**
 * Incremental cloud read: manifest (1 read) + only the shards whose rev moved.
 * No Firebase imports — the caller injects readers and the persistent cache.
 *
 * Full shard read (up to 176 docs) happens ONLY for: no cache on this device, a
 * progress-epoch change (real reset), or a rev-unaware (old client) writer seen
 * since the last vouch — and that last case is rate limited. Never periodic.
 *
 * Protocol details: see cloudSaveShards.js (shardRevs / revStamp / shard `rev`).
 */
import {
  CLOUD_SAVE_SHARDS,
  hydrateSaveFromCloudShards,
  isShardedSaveManifest,
  shardId,
  shardRevKey,
  SHARD_REVS_KEY,
  REV_STAMP_KEY,
} from './cloudSaveShards.js';

export const CACHE_VERSION = 1;
export const LEGACY_FULL_READ_MIN_MS = 6 * 60 * 60 * 1000;

const isRecord = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const sameJson = (a, b) => { try { return JSON.stringify(a) === JSON.stringify(b); } catch { return false; } };

export const groupsFromCache = (entry) => Object.fromEntries(CLOUD_SAVE_SHARDS.map((d) => [
  d.collection,
  Array.from({ length: d.count }, (_, i) => entry?.shards?.[shardRevKey(d.collection, i)] || {}),
]));

/** Save assembled from a persistent cache entry alone (0 reads); null if unusable. */
export const saveFromCacheEntry = (entry) => (
  entry && entry.v === CACHE_VERSION && isRecord(entry.manifest)
    ? hydrateSaveFromCloudShards(entry.manifest, groupsFromCache(entry))
    : null
);

/**
 * @param {object} o
 * @param {() => Promise<object|null>} o.readManifest raw manifest doc data (1 read)
 * @param {(collection: string, index: number) => Promise<{entries?: object, rev?: number}|null>} o.readShard (1 read)
 * @param {() => Promise<Record<string, {entries: object, rev?: number}>>} o.readAllShards keyed by shardRevKey
 * @param {object|null} o.entry persistent cache entry for this uid
 * @returns {Promise<{ save: object|null, sharded: boolean, entry: object|null, reads: object }>}
 */
export const readCloudSaveIncremental = async ({
  readManifest, readShard, readAllShards, entry, now = () => Date.now(),
  legacyFullReadMinMs = LEGACY_FULL_READ_MIN_MS,
}) => {
  const reads = { manifest: 1, shards: 0, mode: 'none' };
  const manifest = await readManifest();
  if (!manifest) return { save: null, sharded: false, entry: null, reads };
  if (!isShardedSaveManifest(manifest)) {
    // Legacy inline save or tombstone: the manifest IS the save. Drop any shard cache.
    return { save: manifest, sharded: false, entry: null, reads };
  }

  const epoch = Number(manifest.progressEpoch) || 0;
  const usable = entry && entry.v === CACHE_VERSION && entry.epoch === epoch && isRecord(entry.shards);
  const revs = isRecord(manifest[SHARD_REVS_KEY]) ? manifest[SHARD_REVS_KEY] : {};
  const revsTrusted = manifest[REV_STAMP_KEY] !== undefined && manifest[REV_STAMP_KEY] === manifest.timestamp;

  let next;
  if (usable && revsTrusted) {
    // Normal path: re-read only shards whose rev is above what we hold.
    reads.mode = 'incremental';
    const changed = Object.entries(revs).filter(([key, rev]) => (Number(rev) || 0) > (Number(entry.revs?.[key]) || 0));
    const shards = { ...entry.shards };
    const haveRevs = { ...entry.revs };
    await Promise.all(changed.map(async ([key]) => {
      const [collection, id] = [key.slice(0, key.lastIndexOf('_')), key.slice(key.lastIndexOf('_') + 1)];
      const descriptor = CLOUD_SAVE_SHARDS.find((d) => d.collection === collection);
      const index = Number(id);
      if (!descriptor || !Number.isInteger(index) || index < 0 || index >= descriptor.count || shardId(index) !== id) return;
      const doc = await readShard(collection, index);
      reads.shards += 1;
      shards[key] = isRecord(doc?.entries) ? doc.entries : {};
      haveRevs[key] = Math.max(Number(doc?.rev) || 0, Number(revs[key]) || 0);
    }));
    next = { ...entry, manifest, shards, revs: haveRevs, timestamp: manifest.timestamp, pendingBumps: [] };
  } else if (usable && (manifest.timestamp === entry.timestamp
      || (entry.lastFullReadAt && now() - entry.lastFullReadAt < legacyFullReadMinMs))) {
    // A rev-unaware writer touched the cloud, but nothing changed since we last
    // looked, or we fully read recently: reuse the cache (merges are additive, so a
    // slightly stale view never loses data) instead of re-reading everything.
    reads.mode = 'cache-legacy';
    next = { ...entry, manifest };
  } else {
    // Genuine first load on this device, a real epoch reset, or (rate-limited)
    // a rev-unaware writer: the only time every shard is read.
    reads.mode = 'full';
    const all = await readAllShards();
    reads.shards = Object.keys(all).length;
    const shards = {};
    const haveRevs = {};
    const bumps = new Set(usable ? (entry.pendingBumps || []) : []); // carry over un-pushed reconciles
    for (const [key, doc] of Object.entries(all)) {
      shards[key] = isRecord(doc?.entries) ? doc.entries : {};
      haveRevs[key] = Math.max(Number(doc?.rev) || 0, Number(revs[key]) || 0);
      // Cloud rev can't be trusted here: flag shards that differ from what other
      // readers may hold so the next push bumps their revs.
      if (!revsTrusted && !(usable && sameJson(entry.shards[key], shards[key]))) bumps.add(key);
    }
    next = {
      v: CACHE_VERSION, epoch, manifest, shards, revs: haveRevs, timestamp: manifest.timestamp,
      verifiedTimestamp: manifest.timestamp, lastFullReadAt: now(),
      pendingBumps: revsTrusted ? [] : [...bumps],
    };
  }
  next.v = CACHE_VERSION;
  next.epoch = epoch;
  return { save: saveFromCacheEntry(next), sharded: true, entry: next, reads };
};
