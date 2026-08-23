import { describe, it, expect } from 'vitest';
import { computeShardEntryUpdates } from './cloudSaveShards.js';

// Firestore behavior note:
// - Client `set(data, { merge: true })` uses the SDK's field-mask of LEAF paths
//   (e.g. "entries.x"), so sibling keys under `entries` are preserved.
// - `update({ entries: { x: v } })` would overwrite the whole `entries` map.
// - An empty `{ entries: {} }` with merge:true would wipe `entries` — callers
//   must skip empty merges (the write path already guards this).
// These tests only verify the helper's diffing (new/changed keys, no deletions).
// They do NOT attempt to simulate Firestore writes.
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
});

