import { beforeEach, describe, expect, it } from 'vitest';
import {
  setCachedProgressEpoch,
  getCachedProgressEpoch,
  resetCachedProgressEpoch,
  getSaveEpoch,
  isSaveStaleForEpoch,
  isProgressTombstone,
} from './progressEpoch.js';

beforeEach(() => resetCachedProgressEpoch());

describe('cached progress epoch', () => {
  it('starts at 0 (guest / never-cleared account)', () => {
    expect(getCachedProgressEpoch()).toBe(0);
  });

  it('caches and reads back the epoch', () => {
    setCachedProgressEpoch(3);
    expect(getCachedProgressEpoch()).toBe(3);
  });

  it('is monotonic — stale lower values never roll the cache back', () => {
    setCachedProgressEpoch(5);
    setCachedProgressEpoch(2);
    expect(getCachedProgressEpoch()).toBe(5);
  });

  it('ignores malformed values', () => {
    setCachedProgressEpoch('nonsense');
    setCachedProgressEpoch(null);
    expect(getCachedProgressEpoch()).toBe(0);
  });

  it('resets for account switches', () => {
    setCachedProgressEpoch(4);
    resetCachedProgressEpoch();
    expect(getCachedProgressEpoch()).toBe(0);
  });
});

describe('getSaveEpoch / isSaveStaleForEpoch', () => {
  it('treats absent/malformed stamps as epoch 0 (pre-feature saves)', () => {
    expect(getSaveEpoch(null)).toBe(0);
    expect(getSaveEpoch({})).toBe(0);
    expect(getSaveEpoch({ progressEpoch: 'x' })).toBe(0);
    expect(getSaveEpoch({ progressEpoch: 2 })).toBe(2);
  });

  it('flags blobs stamped below the epoch as stale', () => {
    expect(isSaveStaleForEpoch({ progressEpoch: 1 }, 2)).toBe(true);
    expect(isSaveStaleForEpoch({}, 2)).toBe(true);           // unstamped = pre-wipe
    expect(isSaveStaleForEpoch({ progressEpoch: 2 }, 2)).toBe(false);
    expect(isSaveStaleForEpoch({ progressEpoch: 3 }, 2)).toBe(false);
  });

  it('never flags anything stale at epoch 0 (the never-cleared case)', () => {
    expect(isSaveStaleForEpoch({}, 0)).toBe(false);
    expect(isSaveStaleForEpoch({ progressEpoch: 0 }, 0)).toBe(false);
  });

  it('defaults the epoch argument to the cached value', () => {
    setCachedProgressEpoch(2);
    expect(isSaveStaleForEpoch({ progressEpoch: 1 })).toBe(true);
    expect(isSaveStaleForEpoch({ progressEpoch: 2 })).toBe(false);
  });
});

describe('isProgressTombstone', () => {
  it('requires the flag AND a positive epoch', () => {
    expect(isProgressTombstone({ _tombstone: true, progressEpoch: 1 })).toBe(true);
    expect(isProgressTombstone({ _tombstone: true })).toBe(false);           // forged/no epoch
    expect(isProgressTombstone({ progressEpoch: 3 })).toBe(false);           // normal save
    expect(isProgressTombstone(null)).toBe(false);
  });
});
