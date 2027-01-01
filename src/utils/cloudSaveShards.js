// Dependency-free cloud-save layout shared by the browser and server routes.
//
// A Firestore document is capped at 1 MiB and a large map also used to create
// tens of thousands of automatic index entries.  The save used to be one large
// document; this layout keeps its public shape intact while storing its three
// curriculum-sized maps in deterministic subcollection shards.

export const SHARDED_SAVE_FORMAT = 'sharded-v1';

// At the current real-save size, 128 SRS shards leaves substantial headroom
// even for a 50x expansion.  The smaller ledgers need fewer shards, keeping a
// first migration and an account-clear backup comfortably below Firestore's
// 500-operation atomic batch/transaction limit.
export const CLOUD_SAVE_SHARDS = Object.freeze([
  { key: 'srsMap', collection: 'srs', count: 128 },
  { key: 'charLedger', collection: 'characters', nestedKey: 'chars', count: 16 },
  { key: 'meaningOverrides', collection: 'meanings', nestedKey: 'meanings', count: 32 },
]);

const isRecord = (value) => !!value && typeof value === 'object' && !Array.isArray(value);

// Firestore rejects `undefined` and non-finite numbers. A first-account push
// that still has an undefined field (side stores attached after stripUndefined)
// otherwise fails the whole batch with "invalid-argument" and the UI says
// "Sync failed". Drop those values; keep the rest.
export const sanitizeForFirestore = (value) => {
  if (value === undefined) return undefined;
  if (typeof value === 'number' && !Number.isFinite(value)) return null;
  if (typeof value === 'function' || typeof value === 'symbol') return undefined;
  if (value instanceof Date) {
    const t = value.getTime();
    return Number.isFinite(t) ? value : null;
  }
  if (Array.isArray(value)) {
    return value
      .map((item) => sanitizeForFirestore(item))
      .filter((item) => item !== undefined);
  }
  if (isRecord(value)) {
    const out = {};
    for (const [key, nested] of Object.entries(value)) {
      const next = sanitizeForFirestore(nested);
      if (next !== undefined) out[key] = next;
    }
    return out;
  }
  return value;
};

export const isShardedSaveManifest = (value) => (
  isRecord(value) && value.storageFormat === SHARDED_SAVE_FORMAT
);

export const shardId = (index) => String(index).padStart(3, '0');

// ── Change-detection metadata (additive; old clients ignore and preserve it) ──
// Manifest `shardRevs`: { '<collection>_<id>': rev } — bumped by every writer
// that changes that shard. Shard doc `rev` mirrors it. `revStamp` is the manifest
// `timestamp` the last rev-aware writer vouched for: if `timestamp !== revStamp`
// an old (rev-unaware) client wrote after it, so shard revs can't be trusted and
// readers fall back to one bounded full read. Never part of learner state.
export const SHARD_REVS_KEY = 'shardRevs';
export const REV_STAMP_KEY = 'revStamp';
export const shardRevKey = (collection, index) => `${collection}_${shardId(index)}`;
export const stripTransportMeta = (save) => {
  if (!save || typeof save !== 'object') return save;
  const copy = { ...save };
  delete copy[SHARD_REVS_KEY];
  delete copy[REV_STAMP_KEY];
  return copy;
};
/** Next rev for a shard: strictly above what the cloud already shows. */
export const nextShardRev = (...seen) => Math.max(Date.now(), ...seen.map((n) => (Number(n) || 0) + 1));

// Stable FNV-1a hash.  Identical ids always land in the same document, so a
// later grade normally rewrites just one small SRS shard rather than a blob.
export const shardIndexForKey = (key, count) => {
  let hash = 2166136261;
  const text = String(key);
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) % count;
};

export const splitMapIntoShards = (map, count) => {
  const shards = Array.from({ length: count }, () => ({}));
  if (!isRecord(map)) return shards;
  for (const [key, value] of Object.entries(map)) {
    shards[shardIndexForKey(key, count)][key] = value;
  }
  return shards;
};

const withoutKey = (value, key) => {
  if (!isRecord(value)) return null;
  const copy = { ...value };
  delete copy[key];
  return copy;
};

/**
 * Compute an additive per-key update object for a shard's entries map.
 * - Includes keys that are NEW or whose value CHANGED (by JSON equality).
 * - Never includes deletions (keys present in `before` but missing in `after`).
 *   This keeps cloud progress union-safe across devices: later writes do not
 *   remove entries created by another device.
 */
export const computeShardEntryUpdates = (before, after) => {
  const prev = isRecord(before) ? before : {};
  const next = isRecord(after) ? after : {};
  const updates = {};
  for (const [key, value] of Object.entries(next)) {
    const was = prev[key];
    let changed = false;
    try {
      changed = JSON.stringify(was) !== JSON.stringify(value);
    } catch {
      changed = true;
    }
    if (changed) updates[key] = value;
  }
  return updates;
};

/**
 * Convert the familiar in-memory save shape into a small manifest plus shard
 * payloads. The returned manifest intentionally has no large learner maps.
 */
export const splitSaveForCloud = (save) => {
  const source = stripTransportMeta(isRecord(save) ? save : {});
  const manifest = { ...source, storageFormat: SHARDED_SAVE_FORMAT };
  const shards = {};

  for (const descriptor of CLOUD_SAVE_SHARDS) {
    const map = descriptor.nestedKey
      ? source?.[descriptor.key]?.[descriptor.nestedKey]
      : source?.[descriptor.key];
    shards[descriptor.collection] = splitMapIntoShards(map, descriptor.count);

    if (descriptor.nestedKey) {
      const meta = withoutKey(source[descriptor.key], descriptor.nestedKey);
      if (meta) manifest[descriptor.key] = meta;
      else delete manifest[descriptor.key];
    } else {
      delete manifest[descriptor.key];
    }
  }
  return { manifest, shards };
};

/** Rebuild the legacy-compatible complete save used by merge/load code. */
export const hydrateSaveFromCloudShards = (manifest, shardGroups = {}) => {
  if (!isShardedSaveManifest(manifest)) return manifest || null;
  const save = stripTransportMeta(manifest);
  delete save.storageFormat;

  for (const descriptor of CLOUD_SAVE_SHARDS) {
    const joined = Object.assign({}, ...(shardGroups[descriptor.collection] || []));
    if (descriptor.nestedKey) {
      save[descriptor.key] = {
        ...(isRecord(manifest[descriptor.key]) ? manifest[descriptor.key] : {}),
        [descriptor.nestedKey]: joined,
      };
    } else {
      save[descriptor.key] = joined;
    }
  }
  return save;
};

export const cloudShardDocumentIds = (descriptor) => (
  Array.from({ length: descriptor.count }, (_, index) => shardId(index))
);
