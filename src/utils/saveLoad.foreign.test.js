import { describe, it, expect } from 'vitest';
import { isForeignSave } from './saveLoad.js';

// Guards the shared-device leak: a local save owned by a different signed-in
// account must never be adopted by the account currently signing in.
describe('isForeignSave', () => {
  it('treats a save owned by a different uid as foreign', () => {
    expect(isForeignSave({ ownerUid: 'userA' }, 'userB')).toBe(true);
  });

  it('treats the user’s own save as not foreign', () => {
    expect(isForeignSave({ ownerUid: 'userA' }, 'userA')).toBe(false);
  });

  it('treats a guest/unowned save (null or absent owner) as not foreign', () => {
    expect(isForeignSave({ ownerUid: null }, 'userA')).toBe(false);
    expect(isForeignSave({ srsMap: {} }, 'userA')).toBe(false);
  });

  it('treats null/undefined local as not foreign', () => {
    expect(isForeignSave(null, 'userA')).toBe(false);
    expect(isForeignSave(undefined, 'userA')).toBe(false);
  });
});
