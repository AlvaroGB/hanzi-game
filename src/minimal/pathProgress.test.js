import { describe, it, expect, beforeEach } from 'vitest';
import {
  PATH_CHAR_MARKS,
  recordCharPathMark,
  getPathDone,
  clearPathDone,
  markPathStepDone,
} from './pathProgress.js';

beforeEach(() => {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
    get length() { return store.size; },
    key: (i) => [...store.keys()][i] ?? null,
  };
  clearPathDone();
});

describe('recordCharPathMark', () => {
  it('does not tick Characters until PATH_CHAR_MARKS marks', () => {
    for (let i = 1; i < PATH_CHAR_MARKS; i++) {
      expect(recordCharPathMark()).toBe(false);
      expect(getPathDone().has('characters')).toBe(false);
    }
    expect(recordCharPathMark()).toBe(true);
    expect(getPathDone().has('characters')).toBe(true);
  });

  it('markPathStepDone remains idempotent', () => {
    markPathStepDone('smart-mix');
    markPathStepDone('smart-mix');
    expect([...getPathDone()]).toEqual(['smart-mix']);
  });

  it('persists character path aliases together', () => {
    markPathStepDone('drill-char-discover');
    const done = getPathDone();
    expect(done.has('drill-char-discover')).toBe(true);
    expect(done.has('characters-today')).toBe(true);
    expect(done.has('characters')).toBe(true);
  });

  it('persists sound path aliases together', () => {
    markPathStepDone('tone-gym');
    const done = getPathDone();
    expect(done.has('tone-gym')).toBe(true);
    expect(done.has('reinforce')).toBe(true);
    expect(done.has('drill-tone-gym')).toBe(true);
    expect(done.has('sounds-today')).toBe(true);
  });
});
