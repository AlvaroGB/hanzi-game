import { describe, expect, it, vi } from 'vitest';

vi.mock('../firebase', () => ({
  auth: { currentUser: null },
  saveToCloud: vi.fn(() => Promise.resolve()),
  deleteCloudSave: vi.fn(() => Promise.resolve()),
}));

import { computeCloudSyncRisky, getCloudSyncState } from './saveLoad.js';

// The sign-out flow reads this predicate to decide whether to warn the user that
// their latest progress might not be safely in the cloud yet.
describe('computeCloudSyncRisky', () => {
  it('is safe when idle and the last push succeeded', () => {
    expect(computeCloudSyncRisky({ inFlight: 0, lastPushOk: true, lastPushAt: 1 })).toBe(false);
  });

  it('is risky while a push is still in flight', () => {
    expect(computeCloudSyncRisky({ inFlight: 1, lastPushOk: true, lastPushAt: 0 })).toBe(true);
    expect(computeCloudSyncRisky({ inFlight: 3, lastPushOk: true, lastPushAt: 0 })).toBe(true);
  });

  it('is risky when the last push failed', () => {
    expect(computeCloudSyncRisky({ inFlight: 0, lastPushOk: false, lastPushAt: 5 })).toBe(true);
  });

  it('is safe by default and never throws on a missing state', () => {
    expect(computeCloudSyncRisky(null)).toBe(false);
    expect(computeCloudSyncRisky(undefined)).toBe(false);
  });

  it('exposes a copied snapshot of the live state (no external mutation)', () => {
    const a = getCloudSyncState();
    const b = getCloudSyncState();
    expect(a).not.toBe(b); // fresh object each call
    expect(a).toMatchObject({ inFlight: expect.any(Number), lastPushOk: expect.any(Boolean) });
    a.inFlight = 999; // mutating the snapshot must not affect the module
    expect(getCloudSyncState().inFlight).not.toBe(999);
  });
});
