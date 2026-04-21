import { describe, expect, it } from 'vitest';

import {
  getGuestBootstrapDecision,
  getGuestBootstrapScope,
  getSignedInBootstrapDecision,
  getUserBootstrapScope,
} from './saveBootstrapScope.js';

describe('save bootstrap scope decisions', () => {
  it('hydrates the guest scope only once during standalone auto-guest startup', () => {
    const firstPass = getGuestBootstrapDecision(null, { isGuest: true, uid: null });
    const secondPass = getGuestBootstrapDecision(firstPass.nextScope, { isGuest: true, uid: null });

    expect(firstPass).toEqual({ shouldHydrate: true, nextScope: getGuestBootstrapScope() });
    expect(secondPass).toEqual({ shouldHydrate: false, nextScope: getGuestBootstrapScope() });
  });

  it('still hydrates the signed-in scope after a guest-first bootstrap', () => {
    const guestPass = getGuestBootstrapDecision(null, { isGuest: true, uid: null });
    const signedInPass = getSignedInBootstrapDecision(guestPass.nextScope, 'google-user-1');
    const repeatSignedInPass = getSignedInBootstrapDecision(signedInPass.nextScope, 'google-user-1');

    expect(guestPass).toEqual({ shouldHydrate: true, nextScope: getGuestBootstrapScope() });
    expect(signedInPass).toEqual({
      shouldHydrate: true,
      nextScope: getUserBootstrapScope('google-user-1'),
    });
    expect(repeatSignedInPass).toEqual({
      shouldHydrate: false,
      nextScope: getUserBootstrapScope('google-user-1'),
    });
  });

  it('does not let guest hydration run once a signed-in user is present', () => {
    expect(getGuestBootstrapDecision(getGuestBootstrapScope(), { isGuest: true, uid: 'google-user-1' })).toEqual({
      shouldHydrate: false,
      nextScope: getGuestBootstrapScope(),
    });
  });

  it('hydrates again when a different signed-in user becomes active', () => {
    const currentScope = getUserBootstrapScope('google-user-1');

    expect(getSignedInBootstrapDecision(currentScope, 'google-user-2')).toEqual({
      shouldHydrate: true,
      nextScope: getUserBootstrapScope('google-user-2'),
    });
  });

  it('resets cleanly when there is no signed-in user yet', () => {
    expect(getSignedInBootstrapDecision(getGuestBootstrapScope(), null)).toEqual({
      shouldHydrate: false,
      nextScope: null,
    });
  });
});
