import { describe, it, expect, beforeEach } from 'vitest';
import { pickPool } from './Study.jsx';

beforeEach(() => {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
  };
});

describe('pickPool char-discover', () => {
  it('serves a compact set of frontier single-char cards even when none are introduced', () => {
    const pool = pickPool([1, 2, 3], {}, 12, null, false, null, 'char-discover', false);
    expect(pool.length).toBeGreaterThan(0);
    expect(pool.length).toBeLessThanOrEqual(4);
    expect(pool.every((c) => c.mode === 'char-discover')).toBe(true);
    expect(pool.every((c) => [...c.word.hanzi].length === 1)).toBe(true);
  });
});
