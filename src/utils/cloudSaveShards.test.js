import { describe, expect, it } from 'vitest';
import {
  CLOUD_SAVE_SHARDS,
  SHARDED_SAVE_FORMAT,
  hydrateSaveFromCloudShards,
  sanitizeForFirestore,
  shardIndexForKey,
  splitSaveForCloud,
} from './cloudSaveShards.js';

describe('cloud save shards', () => {
  const source = {
    version: 12,
    progressEpoch: 2,
    srsMap: { ni: { lastSeen: 1 }, hao: { lastSeen: 2 } },
    charLedger: { version: 1, prefs: { filter: 'all' }, chars: { 你: { status: 'learned' } } },
    meaningOverrides: { version: 1, prefs: { showOverrides: false }, meanings: { ni: { status: 'seen' } } },
    sideProgress: { belts: { recall: 3 } },
  };

  it('round-trips the complete legacy-compatible save shape', () => {
    const { manifest, shards } = splitSaveForCloud(source);
    expect(manifest.storageFormat).toBe(SHARDED_SAVE_FORMAT);
    expect(manifest.srsMap).toBeUndefined();
    expect(manifest.charLedger).toEqual({ version: 1, prefs: { filter: 'all' } });
    const roundTrip = hydrateSaveFromCloudShards(manifest, shards);
    expect(roundTrip).toEqual(source);
  });

  it('uses a stable, bounded shard for every learner key', () => {
    const srs = CLOUD_SAVE_SHARDS.find((x) => x.key === 'srsMap');
    expect(shardIndexForKey('ni', srs.count)).toBe(shardIndexForKey('ni', srs.count));
    expect(shardIndexForKey('ni', srs.count)).toBeLessThan(srs.count);
  });

  it('does not put curriculum-sized maps in the manifest', () => {
    const { manifest } = splitSaveForCloud({
      ...source,
      srsMap: Object.fromEntries(Array.from({ length: 5000 }, (_, i) => [`word-${i}`, { lastSeen: i }])),
    });
    expect(manifest.srsMap).toBeUndefined();
    expect(JSON.stringify(manifest).length).toBeLessThan(1000);
  });

  it('keeps a 50x HSK-sized SRS payload well below Firestore’s 1 MiB document cap', () => {
    // 879 is the audited real-account key count. Use deliberately fat 700-byte
    // cards so this test models more than 50x the current ~570 KiB save.
    const map = Object.fromEntries(Array.from({ length: 879 * 50 }, (_, i) => [
      `word-${i}`,
      { lastSeen: i + 1, state: 'review', detail: 'x'.repeat(700) },
    ]));
    const { shards } = splitSaveForCloud({ srsMap: map });
    const largest = Math.max(...shards.srs.map((shard) => JSON.stringify({ entries: shard }).length));
    expect(largest).toBeLessThan(750_000);
  });
});

describe('sanitizeForFirestore', () => {
  it('drops undefined fields that would fail a first-account batch write', () => {
    expect(sanitizeForFirestore({
      lastSeen: 1,
      ghost: undefined,
      ease: Number.NaN,
      nested: { ok: true, skip: undefined },
    })).toEqual({
      lastSeen: 1,
      ease: null,
      nested: { ok: true },
    });
  });

  it('leaves a typical first-session save intact', () => {
    const save = {
      version: 12,
      srsMap: {},
      stats: { gamesPlayed: 0, timePlayed: 0 },
      hskLevels: [1],
      hskFocusLevel: 1,
      progressEpoch: 0,
    };
    expect(sanitizeForFirestore(save)).toEqual(save);
  });
});
