// ── Progress shrink-guard tests ─────────────────────────────────────────────
// The incident these encode: an empty/collapsed save was pushed over a rich
// cloud save, and because saveToCloud REPLACES the doc the account's whole study
// history went with it. The guard must block that while never standing in the
// way of the two legitimate ways a save gets small — a deliberate
// clear-progress (epoch advances) and a brand-new account (no high-water mark).
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  SHRINK_MIN_HWM,
  countStudiedSrsEntries,
  evaluateProgressShrink,
  guardCloudPush,
  hwmStorageKey,
  isAutomatedDestructiveBlocked,
  isLocalHostname,
  mayWriteShardedSave,
  nextProgressMark,
  outgoingCloudSaveLooksLikeWipe,
  readProgressMark,
  writeProgressMark,
} from './progressGuard.js';

const createStorage = () => {
  const store = new Map();
  return {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => { store.set(key, String(value)); },
    removeItem: (key) => { store.delete(key); },
    clear: () => { store.clear(); },
  };
};

beforeEach(() => {
  global.localStorage = createStorage();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

describe('evaluateProgressShrink', () => {
  it('blocks a zero-studied push against any real mark (THE regression)', () => {
    const verdict = evaluateProgressShrink({ studied: 0, epoch: 2, mark: { studied: 800, epoch: 2 } });
    expect(verdict).toMatchObject({ reason: 'zero', studied: 0, hwm: 800 });
  });

  it('blocks a collapsed (but non-empty) push below 20% of the mark', () => {
    expect(evaluateProgressShrink({ studied: 10, epoch: 0, mark: { studied: 800, epoch: 0 } }))
      .toMatchObject({ reason: 'shrink', studied: 10, hwm: 800 });
  });

  it('allows a modest dip that is not a collapse', () => {
    expect(evaluateProgressShrink({ studied: 700, epoch: 0, mark: { studied: 800, epoch: 0 } })).toBeNull();
    expect(evaluateProgressShrink({ studied: 800, epoch: 0, mark: { studied: 800, epoch: 0 } })).toBeNull();
  });

  it('allows the post-clear empty write (epoch advanced past the mark)', () => {
    expect(evaluateProgressShrink({ studied: 0, epoch: 3, mark: { studied: 800, epoch: 2 } })).toBeNull();
  });

  it('is a no-op for a fresh account / new device (mark 0)', () => {
    expect(evaluateProgressShrink({ studied: 0, epoch: 0, mark: { studied: 0, epoch: 0 } })).toBeNull();
    expect(evaluateProgressShrink({ studied: 0, epoch: 0, mark: null })).toBeNull();
    expect(evaluateProgressShrink({})).toBeNull();
  });

  it('applies only the zero rule below the proportional threshold', () => {
    const smallMark = { studied: SHRINK_MIN_HWM - 1, epoch: 0 };
    // 1 of 24 words is 4% — still allowed, because a tiny mark says nothing.
    expect(evaluateProgressShrink({ studied: 1, epoch: 0, mark: smallMark })).toBeNull();
    // …but an empty push is never OK, however small the mark.
    expect(evaluateProgressShrink({ studied: 0, epoch: 0, mark: smallMark }))
      .toMatchObject({ reason: 'zero' });
  });
});

describe('the high-water mark', () => {
  it('only ever climbs within an epoch', () => {
    expect(nextProgressMark({ studied: 100, epoch: 1 }, { studied: 40, epoch: 1 }))
      .toEqual({ studied: 100, epoch: 1 });
    expect(nextProgressMark({ studied: 100, epoch: 1 }, { studied: 140, epoch: 1 }))
      .toEqual({ studied: 140, epoch: 1 });
  });

  it('resets when the epoch advances (a real clear happened)', () => {
    expect(nextProgressMark({ studied: 800, epoch: 1 }, { studied: 0, epoch: 2 }))
      .toEqual({ studied: 0, epoch: 2 });
  });

  it('round-trips through localStorage under a per-scope key', () => {
    writeProgressMark('save_user_abc', { studied: 42, epoch: 1 });
    expect(readProgressMark('save_user_abc')).toEqual({ studied: 42, epoch: 1 });
    // A second account on the same device keeps its own mark.
    expect(readProgressMark('save_user_xyz')).toEqual({ studied: 0, epoch: 0 });
    expect(localStorage.getItem(hwmStorageKey('save_user_abc'))).toBeTruthy();
  });

  it('reads a missing/corrupt record as "no mark" instead of throwing', () => {
    localStorage.setItem(hwmStorageKey('scope'), '{not json');
    expect(readProgressMark('scope')).toEqual({ studied: 0, epoch: 0 });
  });
});

describe('guardCloudPush', () => {
  it('records the mark and allows a healthy push', () => {
    expect(guardCloudPush({ saveKey: 'k', studied: 120, epoch: 0 }).allowed).toBe(true);
    expect(readProgressMark('k').studied).toBe(120);
  });

  it('blocks the next empty push and leaves the mark intact', () => {
    guardCloudPush({ saveKey: 'k', studied: 120, epoch: 0 });
    const verdict = guardCloudPush({ saveKey: 'k', studied: 0, epoch: 0 });
    expect(verdict.allowed).toBe(false);
    expect(verdict.reason).toBe('zero');
    expect(readProgressMark('k').studied).toBe(120);
  });

  it('lets a post-clear empty push through and re-bases the mark', () => {
    guardCloudPush({ saveKey: 'k', studied: 120, epoch: 1 });
    expect(guardCloudPush({ saveKey: 'k', studied: 0, epoch: 2 }).allowed).toBe(true);
    expect(readProgressMark('k')).toEqual({ studied: 0, epoch: 2 });
  });

  it('fails open when storage is unavailable', () => {
    global.localStorage = {
      getItem: () => { throw new Error('denied'); },
      setItem: () => { throw new Error('denied'); },
      removeItem: () => {},
    };
    expect(guardCloudPush({ saveKey: 'k', studied: 0, epoch: 0 }).allowed).toBe(true);
  });
});

describe('outgoingCloudSaveLooksLikeWipe / mayWriteShardedSave', () => {
  const richMark = { studiedHighWater: 800, studiedHighWaterEpoch: 0, progressEpoch: 0 };

  it('blocks an empty srsMap against a rich high-water mark (never writeShardedSave)', () => {
    const wipe = outgoingCloudSaveLooksLikeWipe({ srsMap: {}, ...richMark });
    expect(wipe).toMatchObject({ reason: 'zero', hwm: 800 });
    expect(mayWriteShardedSave({ srsMap: {}, ...richMark })).toBe(false);
  });

  it('blocks a collapsed (non-empty) srsMap below 20% of the mark', () => {
    const srsMap = Object.fromEntries(
      Array.from({ length: 5 }, (_, i) => [`w${i}`, { lastSeen: i + 1 }]),
    );
    expect(countStudiedSrsEntries(srsMap)).toBe(5);
    expect(outgoingCloudSaveLooksLikeWipe({ srsMap, studiedHighWater: 200, studiedHighWaterEpoch: 0, progressEpoch: 0 }))
      .toMatchObject({ reason: 'shrink', studied: 5, hwm: 200 });
    expect(mayWriteShardedSave({ srsMap, studiedHighWater: 200, progressEpoch: 0, studiedHighWaterEpoch: 0 })).toBe(false);
  });

  it('allows the post-clear empty write when epoch advanced (matches notAProgressWipe)', () => {
    expect(mayWriteShardedSave({
      srsMap: {},
      studiedHighWater: 800,
      studiedHighWaterEpoch: 2,
      progressEpoch: 3,
    })).toBe(true);
  });

  it('allows a fresh account (no high-water mark)', () => {
    expect(mayWriteShardedSave({ srsMap: {}, progressEpoch: 0 })).toBe(true);
    expect(mayWriteShardedSave({ srsMap: { ni: { lastSeen: 1 } }, studiedHighWater: 1, progressEpoch: 0 })).toBe(true);
  });

  it('counts nested skill lastSeen the same way saveLoad does', () => {
    expect(countStudiedSrsEntries({
      a: { lastSeen: 0, recall: { lastSeen: 9 } },
      b: { lastSeen: 0 },
      c: { lastSeen: 2 },
    })).toBe(2);
  });
});

describe('automation guard for destructive ops', () => {
  it('treats loopback and .local hosts as local', () => {
    for (const h of ['localhost', '127.0.0.1', '::1', 'dev.local', 'app.localhost', '']) {
      expect(isLocalHostname(h)).toBe(true);
    }
    expect(isLocalHostname('chinese.alvaroga.com')).toBe(false);
    expect(isLocalHostname('hanzi-game.vercel.app')).toBe(false);
  });

  it('blocks a webdriver session on production, allows local QA and real users', () => {
    expect(isAutomatedDestructiveBlocked({ webdriver: true, hostname: 'chinese.alvaroga.com' })).toBe(true);
    expect(isAutomatedDestructiveBlocked({ webdriver: true, hostname: 'localhost' })).toBe(false);
    expect(isAutomatedDestructiveBlocked({ webdriver: false, hostname: 'chinese.alvaroga.com' })).toBe(false);
    expect(isAutomatedDestructiveBlocked({})).toBe(false);
  });
});
