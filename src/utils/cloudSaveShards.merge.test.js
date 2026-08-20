import { describe, it, expect } from 'vitest';
import { computeShardEntryUpdates } from './cloudSaveShards.js';

describe('computeShardEntryUpdates (additive shard-entry merge)', () => {
  it('returns all keys when there is no prior shard', () => {
    const after = { a: { lastSeen: 100 }, b: { lastSeen: 50 } };
    expect(computeShardEntryUpdates(null, after)).toEqual(after);
    expect(computeShardEntryUpdates(undefined, after)).toEqual(after);
    expect(computeShardEntryUpdates({}, after)).toEqual(after);
  });

  it('includes only changed or new keys, never deletions', () => {
    const before = {
      a: { lastSeen: 10, bucket: 1 },
      b: { lastSeen: 20, bucket: 2 },
    };
    const after = {
      a: { lastSeen: 10, bucket: 1 }, // unchanged
      c: { lastSeen: 30, bucket: 3 }, // new
      b: { lastSeen: 25, bucket: 2 }, // changed
      // Note: key `d` intentionally missing — deletion must NOT be emitted
    };
    const updates = computeShardEntryUpdates(before, after);
    expect(updates).toEqual({
      b: { lastSeen: 25, bucket: 2 },
      c: { lastSeen: 30, bucket: 3 },
    });
    expect(Object.prototype.hasOwnProperty.call(updates, 'a')).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(updates, 'd')).toBe(false);
  });

  it('pins the two-writer clobber: disjoint keys merge without loss', () => {
    // Two devices load the same cloud state (empty shard), then each writes a different key.
    const cloudAtLoad = {};
    const writerAAfter = { x: { lastSeen: 111 } };
    const writerBAfter = { y: { lastSeen: 222 } };

    const aUpdates = computeShardEntryUpdates(cloudAtLoad, writerAAfter);
    const bUpdates = computeShardEntryUpdates(cloudAtLoad, writerBAfter);

    // Batch.set(..., { merge: true }) with these partial maps preserves both keys.
    const cloudUnion = { entries: { ...aUpdates, ...bUpdates } };
    expect(cloudUnion).toEqual({ entries: { x: { lastSeen: 111 }, y: { lastSeen: 222 } } });
  });
});

