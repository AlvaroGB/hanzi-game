// Persistent (IndexedDB) copy of the last cloud save per user, so a reload reads
// a manifest + changed shards instead of every shard. It is a CACHE of cloud
// data only: losing it costs one full read, never progress. Tests/SSR get an
// in-memory fallback. Keyed per uid; never shared across accounts.
const DB_NAME = 'duomian-cloud-cache';
const STORE = 'kv';

const memory = new Map();
let dbPromise = null;

const openDb = () => {
  if (typeof indexedDB === 'undefined' || !indexedDB) return Promise.resolve(null);
  if (!dbPromise) {
    dbPromise = new Promise((resolve) => {
      try {
        const req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = () => req.result.createObjectStore(STORE);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
        req.onblocked = () => resolve(null);
      } catch { resolve(null); }
    });
  }
  return dbPromise;
};

const tx = (db, mode, fn) => new Promise((resolve, reject) => {
  const t = db.transaction(STORE, mode);
  const req = fn(t.objectStore(STORE));
  t.oncomplete = () => resolve(req?.result);
  t.onerror = () => reject(t.error);
  t.onabort = () => reject(t.error);
});

const key = (uid) => `cloud:${uid}`;

export const loadCloudCache = async (uid) => {
  if (!uid) return null;
  try {
    const db = await openDb();
    if (!db) return memory.get(key(uid)) || null;
    return (await tx(db, 'readonly', (s) => s.get(key(uid)))) || null;
  } catch { return null; }
};

export const saveCloudCache = async (uid, entry) => {
  if (!uid || !entry) return;
  try {
    const db = await openDb();
    if (!db) { memory.set(key(uid), entry); return; }
    await tx(db, 'readwrite', (s) => s.put(entry, key(uid)));
  } catch { /* cache only */ }
};

export const dropCloudCache = async (uid) => {
  if (!uid) return;
  memory.delete(key(uid));
  try {
    const db = await openDb();
    if (db) await tx(db, 'readwrite', (s) => s.delete(key(uid)));
  } catch { /* cache only */ }
};
