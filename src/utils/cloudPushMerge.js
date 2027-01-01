/**
 * Read-merge-write for one cloud push. No Firebase imports: the caller injects
 * the store and owns refs, transactions, and the on-device cache.
 *
 * @typedef {object} CloudPushTx
 * @property {(ref: unknown) => Promise<object|null>} get Plain data, or null. All reads before any write.
 * @property {(ref: unknown, value: object, opts?: { merge?: boolean }) => void} set
 *
 * @typedef {object} CloudPushStore
 * @property {unknown} manifestRef
 * @property {(collection: string, id: string) => unknown} shardRef
 * @property {(fn: (tx: CloudPushTx) => Promise<unknown>) => Promise<unknown>} runTransaction
 */

import { mergeSrsEntry, mergeSavesRespectingEpoch } from './saveLoad.js';
import {
  CLOUD_SAVE_SHARDS,
  SHARDED_SAVE_FORMAT,
  splitSaveForCloud,
  splitMapIntoShards,
  shardId,
  sanitizeForFirestore,
  isShardedSaveManifest,
  shardRevKey,
  nextShardRev,
  stripTransportMeta,
  SHARD_REVS_KEY,
  REV_STAMP_KEY,
} from './cloudSaveShards.js';
import { getSaveEpoch, isProgressTombstone, isSaveStaleForEpoch } from './progressEpoch.js';
import { mergeCharLedgers } from '../minimal/charLedger.js';
import { mergeMeaningOverrides } from '../minimal/meaningOverrides.js';

const sameJson = (a, b) => {
  try { return JSON.stringify(a) === JSON.stringify(b); } catch { return false; }
};

const isRecord = (value) => !!value && typeof value === 'object' && !Array.isArray(value);

const stableJson = (value) => JSON.stringify(value, (_k, v) => (
  isRecord(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, v[k]])) : v
));

const CONTRIBUTED_KEYS = [
  'stats', 'chatStats', 'sideProgress', 'hskLevels', 'rankRecords', 'yunFacts',
  'mockExams', 'hskGoalHistory', 'firstSmartTrainingCompleted', 'hskFocusLevel',
];

/** Union of one shard's keys. `descriptor.collection` picks the merger. */
export const mergeShardEntries = (descriptor, localEntries, cloudEntries) => {
  const local = isRecord(localEntries) ? localEntries : {};
  const cloud = isRecord(cloudEntries) ? cloudEntries : {};
  if (descriptor.collection === 'characters') {
    return mergeCharLedgers({ chars: local }, { chars: cloud }).chars;
  }
  if (descriptor.collection === 'meanings') {
    return mergeMeaningOverrides({ meanings: local }, { meanings: cloud }).meanings;
  }
  const out = {};
  for (const key of new Set([...Object.keys(local), ...Object.keys(cloud)])) {
    out[key] = mergeSrsEntry(local[key], cloud[key]);
  }
  return out;
};

// Manifest keeps ledger meta (version, prefs) and never the entry maps.
const withoutShardMaps = (save) => {
  if (!isRecord(save)) return null;
  const copy = stripTransportMeta(save);
  delete copy.storageFormat;
  delete copy.srsMap;
  for (const descriptor of CLOUD_SAVE_SHARDS) {
    if (!descriptor.nestedKey || !isRecord(copy[descriptor.key])) continue;
    const meta = { ...copy[descriptor.key] };
    delete meta[descriptor.nestedKey];
    if (Object.keys(meta).length) copy[descriptor.key] = meta;
    else delete copy[descriptor.key];
  }
  return copy;
};

// Legacy (non-sharded, non-tombstone) manifests still store the maps inline.
const legacyEntries = (cloud, descriptor, index) => {
  if (!cloud || isShardedSaveManifest(cloud) || isProgressTombstone(cloud)) return {};
  const map = descriptor.nestedKey
    ? cloud[descriptor.key]?.[descriptor.nestedKey]
    : cloud[descriptor.key];
  return splitMapIntoShards(map, descriptor.count)[index] || {};
};

// A legacy (inline-map) manifest is rewritten wholesale by this push: every shard is ours.
const migratingFromLegacy = (cloud) => !!cloud && !isShardedSaveManifest(cloud) && !isProgressTombstone(cloud);

const pool = async (items, limit, fn) => {
  const out = new Array(items.length);
  if (!items.length) return out;
  let cursor = 0;
  const width = Math.min(Math.max(1, limit | 0), items.length);
  await Promise.all(Array.from({ length: width }, async () => {
    while (cursor < items.length) {
      const i = cursor;
      cursor += 1;
      out[i] = await fn(items[i]);
    }
  }));
  return out;
};

const overlayShard = (save, descriptor, entries) => {
  if (!isRecord(entries)) return;
  const { key, nestedKey } = descriptor;
  if (!nestedKey) {
    save[key] = { ...(isRecord(save[key]) ? save[key] : {}), ...entries };
    return;
  }
  const bag = isRecord(save[key]) ? save[key] : {};
  save[key] = {
    ...bag,
    [nestedKey]: { ...(isRecord(bag[nestedKey]) ? bag[nestedKey] : {}), ...entries },
  };
};

/**
 * Push `data`, merging touched shards and then the manifest with `store`.
 * `previous` is this device's last cloud snapshot; null means unknown cloud
 * (read every shard — a legacy manifest may hold entries this device lacks).
 *
 * @returns {Promise<{ status: 'stale-epoch' } | { status: 'written', merged: object, cloudContributed: boolean }>}
 */
export const pushMergedSave = async ({
  data, previous = null, store, concurrency = 4, reconcile = null,
}) => {
  const next = splitSaveForCloud(sanitizeForFirestore(data) || {});
  const prev = previous ? splitSaveForCloud(previous) : null;
  const touched = [];
  for (const descriptor of CLOUD_SAVE_SHARDS) {
    const before = prev?.shards?.[descriptor.collection];
    const after = next.shards[descriptor.collection];
    for (let index = 0; index < descriptor.count; index += 1) {
      const localEntries = after[index] || {};
      const dirty = !prev
        || (!sameJson(before[index], localEntries) && Object.keys(localEntries).length > 0);
      if (dirty) touched.push({ descriptor, index, localEntries });
    }
  }

  // Nothing to upload and the manifest only differs by its timestamp: skip the
  // whole round trip (no reads, no writes). Cloud-side extras were already folded
  // into `previous`, so there is nothing this device could contribute.
  if (prev && !touched.length && !reconcile?.bumps?.length) {
    const strip = (m) => { const c = { ...m }; delete c.timestamp; return c; };
    if (stableJson(strip(prev.manifest)) === stableJson(strip(next.manifest))) {
      return { status: 'written', merged: previous, cloudContributed: false, skipped: true };
    }
  }

  const readCloudManifest = (tx) => tx.get(store.manifestRef);
  const seenRevs = {}; // shard key → rev now in the cloud (for the manifest's shardRevs)
  const cloudRevOf = (cloud, key) => (isRecord(cloud?.[SHARD_REVS_KEY]) ? Number(cloud[SHARD_REVS_KEY][key]) || 0 : 0);
  const localStale = (cloud) => !!cloud && getSaveEpoch(data) < getSaveEpoch(cloud);

  // One transaction per shard, `concurrency` at a time. Each shard is atomic,
  // far below Firestore's 500-write limit, and rarely contends. The push is
  // not all-or-nothing across shards: a failure leaves the caller's cache
  // untouched, so the next push re-merges everything it changed. Writes only
  // add or update — data only grows.
  const mergedShards = await pool(touched, concurrency, ({ descriptor, index, localEntries }) => (
    store.runTransaction(async (tx) => {
      const cloud = await readCloudManifest(tx);
      const shardRef = store.shardRef(descriptor.collection, shardId(index));
      const shardDoc = await tx.get(shardRef);
      if (localStale(cloud)) return 'stale';
      const cloudEntries = isProgressTombstone(cloud)
        ? {}
        : { ...legacyEntries(cloud, descriptor, index), ...(shardDoc?.entries || {}) };
      const merged = mergeShardEntries(descriptor, localEntries, cloudEntries);
      const migrating = !!cloud && !isShardedSaveManifest(cloud) && !isProgressTombstone(cloud);
      const updates = {};
      for (const [key, value] of Object.entries(merged)) {
        if (migrating || !sameJson(value, cloudEntries[key])) updates[key] = value;
      }
      // Never send { entries: {} }: merge:true with an empty map masks the
      // whole `entries` field and wipes keys another device just wrote.
      const entries = Object.keys(updates).length ? sanitizeForFirestore(updates) : null;
      const revKey = shardRevKey(descriptor.collection, index);
      const currentRev = Math.max(Number(shardDoc?.rev) || 0, isProgressTombstone(cloud) ? 0 : cloudRevOf(cloud, revKey));
      if (isRecord(entries) && Object.keys(entries).length) {
        const rev = nextShardRev(currentRev);
        tx.set(shardRef, { entries, rev }, { merge: true });
        seenRevs[revKey] = rev;
      } else if (currentRev) {
        seenRevs[revKey] = currentRev; // shard already carries a rev: make sure the manifest does too
      }
      return merged;
    })
  ));
  if (mergedShards.includes('stale')) return { status: 'stale-epoch' };

  const manifestWrite = await store.runTransaction(async (tx) => {
    const cloud = await readCloudManifest(tx);
    if (localStale(cloud)) return { status: 'stale-epoch' };
    const cloudM = withoutShardMaps(cloud);
    const localM = withoutShardMaps(next.manifest);
    const {
      merged: m, effectiveEpoch, localStale: mergeStale,
    } = mergeSavesRespectingEpoch(localM, cloudM, 0);
    if (mergeStale) return { status: 'stale-epoch' };
    const cloudUsable = !!cloudM
      && !isProgressTombstone(cloud)
      && !isSaveStaleForEpoch(cloudM, effectiveEpoch);
    // Local fields win ties. A tombstone (or any stale cloud) contributes none.
    const base = cloudUsable ? { ...cloudM, ...localM } : { ...localM };
    const out = { ...base, ...m };
    delete out.srsMap;
    // mergeSaves drops meta-only ledgers, so base's char/meaning meta survives
    // the spread when `m` omits them. Strip entry maps either way — they live
    // in shards, and a merged ledger must not put them back on the manifest.
    for (const descriptor of CLOUD_SAVE_SHARDS) {
      if (!descriptor.nestedKey || !isRecord(out[descriptor.key])) continue;
      const meta = { ...out[descriptor.key] };
      delete meta[descriptor.nestedKey];
      if (Object.keys(meta).length) out[descriptor.key] = meta;
      else delete out[descriptor.key];
    }
    out.studiedHighWater = Math.max(
      Number(localM.studiedHighWater) || 0,
      cloudUsable ? (Number(cloudM.studiedHighWater) || 0) : 0,
    );
    out.studiedHighWaterEpoch = getSaveEpoch(out);
    out.storageFormat = SHARDED_SAVE_FORMAT;
    // Change-detection metadata. Revs only ever rise (max with what the cloud
    // shows); revStamp is vouched for only when the cloud's revs were trustworthy
    // (no rev-unaware writer since the last vouch) or this device verified the
    // cloud at exactly this manifest version (reconcile.verifiedTimestamp).
    const liveCloud = cloudUsable ? cloud : null;
    const revs = { ...(isRecord(liveCloud?.[SHARD_REVS_KEY]) ? liveCloud[SHARD_REVS_KEY] : {}) };
    for (const [key, rev] of Object.entries(seenRevs)) revs[key] = Math.max(Number(revs[key]) || 0, rev);
    const cloudTs = liveCloud?.timestamp;
    const cloudConsistent = !liveCloud
      || (liveCloud[REV_STAMP_KEY] !== undefined && liveCloud[REV_STAMP_KEY] === cloudTs)
      || (migratingFromLegacy(liveCloud));
    const verified = reconcile?.verifiedTimestamp !== undefined && reconcile.verifiedTimestamp === cloudTs;
    const vouch = cloudConsistent || verified;
    if (verified) {
      for (const key of reconcile.bumps || []) {
        revs[key] = Math.max(nextShardRev(revs[key]), Number(revs[key]) || 0);
      }
    }
    if (Object.keys(revs).length) out[SHARD_REVS_KEY] = revs; else delete out[SHARD_REVS_KEY];
    const stamp = vouch ? out.timestamp : liveCloud?.[REV_STAMP_KEY];
    if (stamp !== undefined) out[REV_STAMP_KEY] = stamp; else delete out[REV_STAMP_KEY];
    const clean = sanitizeForFirestore(out);
    tx.set(store.manifestRef, clean); // full set of the merged manifest
    return { status: 'written', out: clean, cloudUsable, localM, reconciled: verified && vouch };
  });
  if (manifestWrite.status !== 'written') return { status: 'stale-epoch' };

  const { out, cloudUsable, localM, reconciled } = manifestWrite;
  const mergedSave = structuredClone(data);
  touched.forEach((item, i) => overlayShard(mergedSave, item.descriptor, mergedShards[i]));
  for (const [key, value] of Object.entries(out)) {
    if (key === 'storageFormat' || key === 'srsMap' || key === SHARD_REVS_KEY || key === REV_STAMP_KEY) continue;
    const descriptor = CLOUD_SAVE_SHARDS.find((item) => item.key === key);
    if (descriptor?.nestedKey) {
      const prev = isRecord(mergedSave[key]) ? mergedSave[key] : {};
      const nested = descriptor.nestedKey;
      mergedSave[key] = {
        ...prev,
        ...value,
        [nested]: isRecord(prev[nested]) ? prev[nested] : {},
      };
      continue;
    }
    mergedSave[key] = value;
  }

  // Compare like with like: the mergers normalise shape (multi-skill entries,
  // ledger defaults), so diff against "local merged with itself" rather than
  // the raw local entries, or every push would look like a cloud contribution.
  const soloManifest = mergeSavesRespectingEpoch(localM, localM, 0).merged;
  const cloudContributed = mergedShards.some((merged, i) => !sameJson(
    merged,
    mergeShardEntries(touched[i].descriptor, touched[i].localEntries, touched[i].localEntries),
  ))
    || (cloudUsable && CONTRIBUTED_KEYS.some((key) => !sameJson(out[key], soloManifest[key])));
  // Transport info for the persistent cache (never part of `merged`).
  const shardUpdates = touched.map((item, i) => ({
    collection: item.descriptor.collection,
    index: item.index,
    entries: mergedShards[i],
    rev: seenRevs[shardRevKey(item.descriptor.collection, item.index)] || 0,
  }));
  return {
    status: 'written',
    merged: mergedSave,
    cloudContributed,
    shardUpdates,
    shardRevs: out[SHARD_REVS_KEY] || {},
    reconciled: !!reconciled,
  };
};
