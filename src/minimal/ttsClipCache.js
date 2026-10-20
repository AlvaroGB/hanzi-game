// Persistent LRU of TTS MP3 blobs in Cache Storage. The singleton below does not
// touch caches or localStorage until a method runs (safe to import during SSR).

const INDEX_STORAGE_KEY = 'duomian-tts-cache-index-v1';

function readGlobal(read) {
  try {
    return read();
  } catch {
    return null;
  }
}

function originPrefix() {
  try {
    const origin = globalThis.location && globalThis.location.origin;
    if (typeof origin === 'string' && origin && origin !== 'null') return origin;
  } catch {
    /* location can throw in some embeds */
  }
  return 'http://localhost';
}

function cacheUrl(key) {
  return `${originPrefix()}/__tts-cache/${encodeURIComponent(String(key))}`;
}

function totalBytes(index) {
  let sum = 0;
  for (const entry of Object.values(index)) {
    const size = Number(entry && entry.size);
    if (Number.isFinite(size) && size > 0) sum += size;
  }
  return sum;
}

function normalizeIndex(parsed) {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
  const index = {};
  for (const [key, entry] of Object.entries(parsed)) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    const size = Number(entry.size);
    const t = Number(entry.t);
    index[key] = {
      size: Number.isFinite(size) && size >= 0 ? size : 0,
      t: Number.isFinite(t) ? t : 0,
    };
  }
  return index;
}

/**
 * @param {object} [options]
 * @param {string} [options.cacheName]
 * @param {number} [options.maxEntries]
 * @param {number} [options.maxBytes]
 * @param {CacheStorage|null} [options.cachesImpl]
 * @param {Storage|null} [options.storage]
 * @param {() => number} [options.now]
 */
export function createTtsClipCache({
  cacheName = 'duomian-tts-v1',
  maxEntries = 300,
  maxBytes = 30 * 1024 * 1024,
  cachesImpl,
  storage,
  now = () => Date.now(),
} = {}) {
  /** @type {Record<string, { size: number, t: number }>|null} */
  let memoryIndex = null;
  let memoryOnly = false;

  function resolveCaches() {
    if (cachesImpl === null) return null;
    const candidate = cachesImpl === undefined ? readGlobal(() => globalThis.caches) : cachesImpl;
    if (!candidate || typeof candidate.open !== 'function') return null;
    return candidate;
  }

  function resolveStorage() {
    if (storage === null) return null;
    const candidate = storage === undefined ? readGlobal(() => globalThis.localStorage) : storage;
    if (!candidate || typeof candidate.getItem !== 'function' || typeof candidate.setItem !== 'function') {
      return null;
    }
    return candidate;
  }

  function readIndex() {
    if (memoryOnly && memoryIndex) return memoryIndex;
    const store = resolveStorage();
    if (!store) {
      memoryOnly = true;
      if (!memoryIndex) memoryIndex = {};
      return memoryIndex;
    }
    try {
      const raw = store.getItem(INDEX_STORAGE_KEY);
      if (raw == null || raw === '') return {};
      const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
      return normalizeIndex(parsed);
    } catch {
      memoryOnly = true;
      if (!memoryIndex) memoryIndex = {};
      return memoryIndex;
    }
  }

  function writeIndex(index) {
    const store = resolveStorage();
    if (!store) {
      memoryOnly = true;
      memoryIndex = index;
      return;
    }
    try {
      store.setItem(INDEX_STORAGE_KEY, JSON.stringify(index));
      memoryOnly = false;
      memoryIndex = null;
    } catch {
      memoryOnly = true;
      memoryIndex = index;
    }
  }

  async function openCache() {
    const caches = resolveCaches();
    if (!caches) return null;
    try {
      return await caches.open(cacheName);
    } catch {
      return null;
    }
  }

  function pickLru(index, protectKey) {
    const keys = Object.keys(index);
    if (keys.length === 0) return null;
    const pool = keys.length > 1 ? keys.filter((key) => key !== protectKey) : keys;
    let oldestKey = pool[0];
    let oldestT = index[oldestKey] ? Number(index[oldestKey].t) || 0 : 0;
    for (let i = 1; i < pool.length; i += 1) {
      const key = pool[i];
      const t = index[key] ? Number(index[key].t) || 0 : 0;
      if (t < oldestT) {
        oldestT = t;
        oldestKey = key;
      }
    }
    return oldestKey;
  }

  async function evict(cache, index, protectKey) {
    let guard = Object.keys(index).length + 1;
    while (
      guard > 0
      && (Object.keys(index).length > maxEntries || totalBytes(index) > maxBytes)
    ) {
      guard -= 1;
      const victim = pickLru(index, protectKey);
      if (!victim) break;
      try {
        await cache.delete(cacheUrl(victim));
      } catch {
        /* still drop the index slot so a stuck delete can't loop forever */
      }
      delete index[victim];
    }
  }

  async function get(key) {
    try {
      const cache = await openCache();
      if (!cache) return null;
      const response = await cache.match(cacheUrl(key));
      if (!response) return null;
      const blob = await response.blob();
      const index = readIndex();
      index[key] = { size: Number(blob.size) || 0, t: now() };
      writeIndex(index);
      return blob;
    } catch {
      return null;
    }
  }

  async function put(key, blob) {
    try {
      if (!blob || typeof blob.size !== 'number' || blob.size > maxBytes) return false;
      const cache = await openCache();
      if (!cache) return false;
      const type = blob.type || 'audio/mpeg';
      await cache.put(cacheUrl(key), new Response(blob, {
        headers: {
          'Content-Type': type,
          'Content-Length': String(blob.size),
        },
      }));
      const index = readIndex();
      index[key] = { size: blob.size, t: now() };
      await evict(cache, index, key);
      writeIndex(index);
      return true;
    } catch {
      return false;
    }
  }

  async function has(key) {
    try {
      const cache = await openCache();
      if (!cache) return false;
      const response = await cache.match(cacheUrl(key));
      return Boolean(response);
    } catch {
      return false;
    }
  }

  async function clear() {
    try {
      const caches = resolveCaches();
      if (!caches) return false;
      const index = readIndex();
      const cache = await openCache();
      if (cache) {
        for (const key of Object.keys(index)) {
          try {
            await cache.delete(cacheUrl(key));
          } catch {
            /* ignore */
          }
        }
      }
      if (typeof caches.delete === 'function') {
        try {
          await caches.delete(cacheName);
        } catch {
          /* ignore */
        }
      }
      for (const key of Object.keys(index)) delete index[key];
      writeIndex(index);
      return true;
    } catch {
      return false;
    }
  }

  return { get, put, has, clear };
}

export const ttsClipCache = createTtsClipCache();
