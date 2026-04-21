const GUEST_BOOTSTRAP_SCOPE = 'guest';

export const getGuestBootstrapScope = () => GUEST_BOOTSTRAP_SCOPE;

export const getUserBootstrapScope = (uid) => (uid ? `user:${uid}` : null);

export function getSignedInBootstrapDecision(currentScope, uid) {
  const nextScope = getUserBootstrapScope(uid);
  if (!nextScope) {
    return { shouldHydrate: false, nextScope: null };
  }

  return {
    shouldHydrate: currentScope !== nextScope,
    nextScope,
  };
}

export function getGuestBootstrapDecision(currentScope, { isGuest, uid } = {}) {
  const nextScope = getGuestBootstrapScope();
  if (!isGuest || uid) {
    return { shouldHydrate: false, nextScope: currentScope };
  }

  return {
    shouldHydrate: currentScope !== nextScope,
    nextScope,
  };
}
