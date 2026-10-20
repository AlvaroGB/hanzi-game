import { describe, expect, it } from 'vitest';
import { createTtsClipCache } from './ttsClipCache.js';

const INDEX_KEY = 'duomian-tts-cache-index-v1';

function memoryStorage(initial = {}) {
  const data = { ...initial };
  return {
    getItem(key) {
      return Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null;
    },
    setItem(key, value) {
      data[key] = String(value);
    },
    removeItem(key) {
      delete data[key];
    },
  };
}

function requestUrl(request) {
  if (typeof request === 'string') return request;
  if (request && typeof request.url === 'string') return request.url;
  return String(request);
}

function fakeCaches() {
  const buckets = new Map();
  return {
    async open(name) {
      if (!buckets.has(name)) buckets.set(name, new Map());
      const entries = buckets.get(name);
      return {
        async match(request) {
          const hit = entries.get(requestUrl(request));
          return hit ? hit.clone() : undefined;
        },
        async put(request, response) {
          entries.set(requestUrl(request), response.clone());
        },
        async delete(request) {
          return entries.delete(requestUrl(request));
        },
      };
    },
  };
}

function clock() {
  let t = 1000;
  return () => {
    t += 1;
    return t;
  };
}

function blobOf(bytes, type = 'audio/mpeg') {
  const data = typeof bytes === 'number' ? new Uint8Array(bytes) : bytes;
  return new Blob([data], { type });
}

async function byteList(blob) {
  return Array.from(new Uint8Array(await blob.arrayBuffer()));
}

function makeCache(overrides = {}) {
  const storage = overrides.storage || memoryStorage();
  const cachesImpl = Object.prototype.hasOwnProperty.call(overrides, 'cachesImpl')
    ? overrides.cachesImpl
    : fakeCaches();
  const api = createTtsClipCache({
    cachesImpl,
    storage,
    now: overrides.now || clock(),
    maxEntries: overrides.maxEntries,
    maxBytes: overrides.maxBytes,
  });
  return { api, storage };
}

describe('ttsClipCache', () => {
  it('put then get returns a blob with the same bytes and size', async () => {
    const { api } = makeCache();
    const payload = new Uint8Array([1, 2, 3, 9, 8]);
    const blob = blobOf(payload);
    expect(await api.put('nova::1::你好', blob)).toBe(true);
    const got = await api.get('nova::1::你好');
    expect(got).not.toBeNull();
    expect(got.size).toBe(blob.size);
    expect(await byteList(got)).toEqual(Array.from(payload));
    expect(got.type).toBe('audio/mpeg');
  });

  it('returns null on a miss', async () => {
    const { api } = makeCache();
    expect(await api.get('missing')).toBeNull();
    expect(await api.has('missing')).toBe(false);
  });

  it('evicts the least-recently-used entry when over maxEntries', async () => {
    const { api } = makeCache({ maxEntries: 2, maxBytes: 1024 * 1024 });
    const a = blobOf(new Uint8Array([1]));
    const b = blobOf(new Uint8Array([2]));
    const c = blobOf(new Uint8Array([3]));
    expect(await api.put('a', a)).toBe(true);
    expect(await api.put('b', b)).toBe(true);
    expect((await api.get('a')).size).toBe(1); // bump a so b is the LRU
    expect(await api.put('c', c)).toBe(true);

    expect(await api.get('b')).toBeNull();
    expect(await byteList(await api.get('a'))).toEqual([1]);
    expect(await byteList(await api.get('c'))).toEqual([3]);
  });

  it('evicts the least-recently-used entry when over maxBytes', async () => {
    const { api } = makeCache({ maxEntries: 10, maxBytes: 100 });
    expect(await api.put('a', blobOf(40))).toBe(true);
    expect(await api.put('b', blobOf(40))).toBe(true);
    expect((await api.get('a')).size).toBe(40); // bump a so b is the LRU
    expect(await api.put('c', blobOf(40))).toBe(true);

    expect(await api.get('b')).toBeNull();
    expect((await api.get('a')).size).toBe(40);
    expect((await api.get('c')).size).toBe(40);
  });

  it('does not store a blob larger than maxBytes', async () => {
    const { api, storage } = makeCache({ maxEntries: 10, maxBytes: 100 });
    expect(await api.put('big', blobOf(101))).toBe(false);
    expect(await api.get('big')).toBeNull();
    expect(storage.getItem(INDEX_KEY)).toBeNull();

    expect(await api.put('small', blobOf(40))).toBe(true);
    expect((await api.get('small')).size).toBe(40);
  });

  it('resolves get null and put false when cachesImpl is missing', async () => {
    const { api } = makeCache({ cachesImpl: null });
    await expect(api.get('a')).resolves.toBeNull();
    await expect(api.put('a', blobOf(4))).resolves.toBe(false);
    await expect(api.has('a')).resolves.toBe(false);
    await expect(api.clear()).resolves.toBe(false);
  });

  it('tolerates corrupt index JSON', async () => {
    const storage = memoryStorage({ [INDEX_KEY]: '{not json' });
    const { api } = makeCache({ storage, maxEntries: 5, maxBytes: 1000 });
    await expect(api.get('a')).resolves.toBeNull();
    const blob = blobOf(new Uint8Array([4, 5, 6]));
    expect(await api.put('a', blob)).toBe(true);
    const got = await api.get('a');
    expect(got).not.toBeNull();
    expect(got.size).toBe(blob.size);
    expect(await byteList(got)).toEqual([4, 5, 6]);
    expect(JSON.parse(storage.getItem(INDEX_KEY)).a.size).toBe(blob.size);
  });

  it('persists an entry across cache instances that share storage and Cache Storage', async () => {
    const storage = memoryStorage();
    const cachesImpl = fakeCaches();
    const now = clock();
    const opts = { storage, cachesImpl, now, maxEntries: 5, maxBytes: 1000 };
    const first = createTtsClipCache(opts);
    const payload = new Uint8Array([9, 8, 7, 6]);
    const blob = blobOf(payload);
    expect(await first.put('voice::1::你好', blob)).toBe(true);

    const stored = JSON.parse(storage.getItem(INDEX_KEY));
    expect(stored['voice::1::你好']).toMatchObject({ size: blob.size });
    const writtenAt = stored['voice::1::你好'].t;

    const second = createTtsClipCache(opts);
    const got = await second.get('voice::1::你好');
    expect(got).not.toBeNull();
    expect(got.size).toBe(blob.size);
    expect(await byteList(got)).toEqual(Array.from(payload));

    const after = JSON.parse(storage.getItem(INDEX_KEY));
    expect(after['voice::1::你好'].t).toBeGreaterThan(writtenAt);
  });
});
