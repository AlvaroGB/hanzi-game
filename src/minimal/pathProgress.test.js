import { describe, it, expect, beforeEach } from 'vitest';
import {
  shouldMarkStudyPathStep,
  PATH_MIN_STUDY_CARDS,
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

describe('shouldMarkStudyPathStep', () => {
  it('never marks for 0–4 cards on a normal session', () => {
    for (let n = 0; n < PATH_MIN_STUDY_CARDS; n++) {
      expect(shouldMarkStudyPathStep(n, 12, 'mix')).toBe(false);
      expect(shouldMarkStudyPathStep(n, 12, 'drill')).toBe(false);
    }
  });

  it('marks when half a 12-card session (6) is done', () => {
    expect(shouldMarkStudyPathStep(5, 12, 'drill')).toBe(false); // under half
    expect(shouldMarkStudyPathStep(6, 12, 'drill')).toBe(true);
    expect(shouldMarkStudyPathStep(6, 12, 'mix')).toBe(true);
  });

  it('marks when the full session length is reached even if short preset', () => {
    // 8-card setting: half=4 but floor is 5 → need 5; full 8 always works
    expect(shouldMarkStudyPathStep(4, 8, 'mix')).toBe(false);
    expect(shouldMarkStudyPathStep(5, 8, 'mix')).toBe(true);
    expect(shouldMarkStudyPathStep(8, 8, 'mix')).toBe(true);
  });

  it('one card of a focused drill never completes the path row', () => {
    expect(shouldMarkStudyPathStep(1, 12, 'drill')).toBe(false);
  });

  it('refresh allows a slightly shorter solid pass', () => {
    // len 12 → min(5, max(3, 4)) = 4 for refresh path
    expect(shouldMarkStudyPathStep(3, 12, 'refresh')).toBe(false);
    expect(shouldMarkStudyPathStep(4, 12, 'refresh')).toBe(true);
  });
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
});
