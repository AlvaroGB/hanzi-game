// Empty/collapsed srsMap must never reach the Firestore batch inside writeShardedSave.
// Tests run without Firebase env (dbInstance is null). A wipe-shaped blob returns
// before doc()/writeBatch(); a healthy blob proceeds and then throws on the null db.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { saveToCloud, writeShardedSave } from './firebase.js';
import { mayWriteShardedSave } from './utils/progressGuard.js';

const wipe = {
  srsMap: {},
  studiedHighWater: 800,
  studiedHighWaterEpoch: 0,
  progressEpoch: 0,
};

const collapsed = {
  srsMap: Object.fromEntries(Array.from({ length: 5 }, (_, i) => [`w${i}`, { lastSeen: i + 1 }])),
  studiedHighWater: 200,
  studiedHighWaterEpoch: 0,
  progressEpoch: 0,
};

const healthy = {
  srsMap: Object.fromEntries(Array.from({ length: 40 }, (_, i) => [`w${i}`, { lastSeen: i + 1 }])),
  studiedHighWater: 40,
  studiedHighWaterEpoch: 0,
  progressEpoch: 0,
};

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

describe('writeShardedSave last-line shrink guard', () => {
  it('returns before Firestore for an empty srsMap vs a rich high-water mark', async () => {
    expect(mayWriteShardedSave(wipe)).toBe(false);
    await expect(writeShardedSave('u1', wipe)).resolves.toBeUndefined();
    expect(console.warn).toHaveBeenCalledWith(expect.stringMatching(/empty\/collapsed srsMap/));
  });

  it('returns before Firestore for a collapsed (non-empty) srsMap', async () => {
    expect(mayWriteShardedSave(collapsed)).toBe(false);
    await expect(writeShardedSave('u1', collapsed)).resolves.toBeUndefined();
  });

  it('still attempts a healthy write (null db in unit tests throws past the gate)', async () => {
    expect(mayWriteShardedSave(healthy)).toBe(true);
    await expect(writeShardedSave('u1', healthy)).rejects.toThrow();
  });

  it('saveToCloud also refuses a wipe without enqueueing a write', async () => {
    await expect(saveToCloud('u1', wipe)).resolves.toBeUndefined();
    expect(console.warn).toHaveBeenCalledWith(expect.stringMatching(/empty\/collapsed srsMap/));
  });
});
