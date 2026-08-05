// ============================================================
// LOCAL ROLLING SNAPSHOTS — the last line of defence for study progress
// ============================================================
// localStorage holds exactly ONE copy of a save, and every destructive flow
// (clear-progress, sign-out, account delete, a stale-epoch wipe) removes it. The
// cloud copy has the same property: setDoc replaces the doc. So a single bad
// write or a mis-aimed wipe used to leave the learner with nothing to go back
// to. This module keeps a small rolling history of the save blob in IndexedDB —
// a store that NONE of the localStorage-based clear paths touch — so progress
// can always be recovered on the device that earned it.
//
// Policy (all enforced by pure functions below, so it's unit-testable):
//   • at most one snapshot per 6 hours, EXCEPT `force` (taken immediately before
//     clear-progress, sign-out and account deletion — the moments that destroy
//     the live copy, i.e. exactly when a snapshot is worth most)
//   • one after the first successful cloud merge of a session (the richest,
//     freshly-unioned blob a device ever holds)
//   • never snapshot a zero-studied save (nothing to protect, and it would
//     otherwise consume the newest-5 window with useless entries)
//   • keep the 5 newest + the all-time-max-studied record, purge the rest and
//     anything older than 60 days
//
// Scoping: every record carries the save scope (the localStorage save key) and
// the ownerUid it belonged to. A snapshot from another account on a shared
// device is never listed and never restorable — same invariant as isForeignSave
// in saveLoad.js. Account deletion purges the owner's snapshots outright;
// clearAllProgress / clearOnSignOut deliberately do NOT (that's the point).

export const SNAPSHOT_DB_NAME = 'hanziProgressSnapshots';
export const SNAPSHOT_STORE = 'snapshots';
export const SNAPSHOT_DB_VERSION = 1;

export const SNAPSHOT_MIN_INTERVAL_MS = 6 * 60 * 60 * 1000; // 6h
export const SNAPSHOT_KEEP_RECENT = 5;
export const SNAPSHOT_MAX_AGE_MS = 60 * 24 * 60 * 60 * 1000; // 60 days

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

// Mirrors countStudiedMeanings in saveLoad.js. Re-implemented so this module
// stays dependency-free (saveLoad pulls in the client Firebase SDK + vocab bank,
// and this must be safe to import from anywhere, including tests).
export const countSnapshotStudied = (save) => {
  const map = save?.srsMap;
  if (!map || typeof map !== 'object') return 0;
  let n = 0;
  for (const entry of Object.values(map)) {
    if (entry && typeof entry === 'object' && num(entry.lastSeen) > 0) n += 1;
  }
  return n;
};

// ── Pure policy ─────────────────────────────────────────────────────────────
export const shouldTakeSnapshot = ({ studied, force = false, lastCreatedAt = 0, now = Date.now() } = {}) => {
  if (num(studied) <= 0) return false;                 // nothing worth keeping
  if (force) return true;                              // pre-destruction capture
  return num(now) - num(lastCreatedAt) >= SNAPSHOT_MIN_INTERVAL_MS;
};

// Which records to drop: everything outside the newest-5 window, plus anything
// past the 60-day horizon — but the all-time-best (max studied) record is always
// protected, so a device can still reach its richest known state no matter how
// long ago that was.
export const selectSnapshotIdsToDelete = (records = [], now = Date.now()) => {
  const list = [...records].sort((a, b) => num(b.createdAt) - num(a.createdAt));
  const keep = new Set(list.slice(0, SNAPSHOT_KEEP_RECENT).map((r) => r.id));
  let best = null;
  for (const r of list) {
    if (!best || num(r.studied) > num(best.studied)) best = r;
  }
  const protectedId = best?.id;
  const doomed = [];
  for (const r of list) {
    if (r.id === protectedId) continue;
    const tooOld = num(now) - num(r.createdAt) > SNAPSHOT_MAX_AGE_MS;
    if (!keep.has(r.id) || tooOld) doomed.push(r.id);
  }
  return doomed;
};

// A snapshot is this account's only if the owner matches exactly. `null` owner
// means a guest snapshot, which only a guest may restore — an account must not
// silently adopt the device's guest history, and vice versa.
export const isOwnSnapshot = (record, ownerUid = null) => (
  (record?.ownerUid ?? null) === (ownerUid ?? null)
);

export const selectOwnSnapshots = (records = [], { scope = null, ownerUid = null } = {}) => (
  records
    .filter((r) => isOwnSnapshot(r, ownerUid))
    .filter((r) => (scope ? r.scope === scope : true))
    .sort((a, b) => num(b.createdAt) - num(a.createdAt))
);

// Re-stamp a snapshot blob for the account's CURRENT epoch (never lower it, or
// the epoch fence would immediately discard it as pre-clear residue) and give it
// a fresh timestamp so a cloud merge adopts it.
export const stampSnapshotSave = (save, epoch = 0, { now = Date.now() } = {}) => {
  const next = { ...(save || {}) };
  delete next._tombstone;
  delete next.clearedAt;
  next.progressEpoch = Math.max(num(save?.progressEpoch), num(epoch));
  next.timestamp = now;
  next.restoredFromSnapshotAt = now;
  return next;
};

export const summarizeSnapshot = (record) => ({
  id: record?.id,
  scope: record?.scope ?? null,
  ownerUid: record?.ownerUid ?? null,
  createdAt: num(record?.createdAt),
  studied: num(record?.studied),
  epoch: num(record?.epoch),
  reason: record?.reason || null,
});

// ── Storage backend ─────────────────────────────────────────────────────────
// IndexedDB in the browser; an in-memory store everywhere else (tests, SSR,
// private modes where IDB is unavailable). Both expose the same three calls, so
// the policy above is exercised identically in tests and in production.
const memoryStore = new Map();
const memoryAdapter = {
  async getAll() { return [...memoryStore.values()]; },
  async put(record) { memoryStore.set(record.id, record); return record; },
  async remove(ids) { for (const id of ids) memoryStore.delete(id); },
};

let _dbPromise = null;
let _adapter = null;

const openDb = () => {
  if (_dbPromise) return _dbPromise;
  _dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(SNAPSHOT_DB_NAME, SNAPSHOT_DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(SNAPSHOT_STORE)) {
        db.createObjectStore(SNAPSHOT_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB open failed'));
    req.onblocked = () => reject(new Error('IndexedDB blocked'));
  });
  return _dbPromise;
};

const idbRequest = (request) => new Promise((resolve, reject) => {
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error || new Error('IndexedDB request failed'));
});

const idbAdapter = {
  async getAll() {
    const db = await openDb();
    return (await idbRequest(db.transaction(SNAPSHOT_STORE, 'readonly').objectStore(SNAPSHOT_STORE).getAll())) || [];
  },
  async put(record) {
    const db = await openDb();
    await idbRequest(db.transaction(SNAPSHOT_STORE, 'readwrite').objectStore(SNAPSHOT_STORE).put(record));
    return record;
  },
  async remove(ids) {
    if (!ids.length) return;
    const db = await openDb();
    const store = db.transaction(SNAPSHOT_STORE, 'readwrite').objectStore(SNAPSHOT_STORE);
    await Promise.all(ids.map((id) => idbRequest(store.delete(id))));
  },
};

const getAdapter = () => {
  if (_adapter) return _adapter;
  _adapter = (typeof indexedDB !== 'undefined' && indexedDB) ? idbAdapter : memoryAdapter;
  return _adapter;
};

// Any IDB failure (quota, private mode, corrupted store) degrades to the memory
// adapter for the rest of the session rather than throwing into a study flow.
const withAdapter = async (fn, fallback) => {
  try {
    return await fn(getAdapter());
  } catch {
    _adapter = memoryAdapter;
    try { return await fn(memoryAdapter); } catch { return fallback; }
  }
};

const makeId = (scope, createdAt) => {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${scope || 'guest'}|${createdAt}|${rand}`;
};

// ── Async API ───────────────────────────────────────────────────────────────
// Capture the current save. Returns the stored record, or null when policy said
// no (too soon, or nothing studied). Never throws.
export const takeProgressSnapshot = async ({
  save, scope = null, ownerUid = null, reason = 'periodic', force = false, now = Date.now(),
} = {}) => withAdapter(async (adapter) => {
  const studied = countSnapshotStudied(save);
  if (studied <= 0) return null;
  const all = await adapter.getAll();
  const own = selectOwnSnapshots(all, { scope, ownerUid });
  if (!shouldTakeSnapshot({ studied, force, lastCreatedAt: own[0]?.createdAt || 0, now })) return null;
  const record = {
    id: makeId(scope, now),
    scope,
    ownerUid: ownerUid ?? null,
    createdAt: now,
    studied,
    epoch: num(save?.progressEpoch),
    reason,
    save,
  };
  await adapter.put(record);
  // Prune within this owner+scope only, so one account's history can't evict
  // another's on a shared device.
  const doomed = selectSnapshotIdsToDelete([...own, record], now);
  if (doomed.length) await adapter.remove(doomed);
  return record;
}, null);

export const listProgressSnapshots = async ({ scope = null, ownerUid = null } = {}) => withAdapter(
  async (adapter) => selectOwnSnapshots(await adapter.getAll(), { scope, ownerUid }).map(summarizeSnapshot),
  [],
);

// Full record (including the blob). Returns null for a foreign snapshot — the
// ownership check lives here so no caller can skip it.
export const readProgressSnapshot = async (id, { ownerUid = null } = {}) => withAdapter(async (adapter) => {
  const all = await adapter.getAll();
  const record = all.find((r) => r.id === id);
  if (!record || !isOwnSnapshot(record, ownerUid)) return null;
  return record;
}, null);

// Restore: union the snapshot into whatever the device currently holds (never a
// blind overwrite — the learner may have studied since) and stamp it with the
// account's current epoch. Returns the blob for the caller to persist/upload,
// or null when the snapshot is missing or belongs to another account.
export const restoreProgressSnapshot = async (id, {
  ownerUid = null, epoch = 0, currentSave = null, now = Date.now(),
} = {}) => {
  const record = await readProgressSnapshot(id, { ownerUid });
  if (!record) return null;
  let blob = record.save;
  if (currentSave) {
    try {
      const { mergeSaves } = await import('./saveLoad.js');
      blob = mergeSaves(currentSave, record.save);
    } catch { /* merge unavailable — restore the snapshot as-is */ }
  }
  return stampSnapshotSave(blob, epoch, { now });
};

// Account deletion (and only account deletion) purges this owner's snapshots.
// clearAllProgress / clearOnSignOut must never call this: keeping the history
// through a local wipe is the entire reason this store exists.
export const purgeProgressSnapshots = async ({ ownerUid = null, scope = null } = {}) => withAdapter(
  async (adapter) => {
    const own = selectOwnSnapshots(await adapter.getAll(), { scope, ownerUid });
    await adapter.remove(own.map((r) => r.id));
    return own.length;
  },
  0,
);

// Test seam: drop cached adapter/db handles between cases.
export const __resetSnapshotStoreForTests = () => {
  memoryStore.clear();
  _adapter = null;
  _dbPromise = null;
};
