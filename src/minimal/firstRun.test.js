import { describe, expect, it } from 'vitest';
import {
  GUEST_FIRST_SESSION_DONE_KEY,
  GUEST_GATE_SKIPPED_KEY,
  guestHasFirstStudy,
  guestHasFinishedSession,
  guestSkippedGateToday,
  guestSeesTitleScreen,
  appTourShellReady,
  computeNeedsOnboarding,
  localDateKey,
} from './firstRun.js';

const tourBase = {
  needsOnboarding: false,
  firebaseConfigured: true,
  authResolved: true,
  finishingSignIn: false,
  user: null,
  sessionActive: false,
};

describe('firstRun helpers', () => {
  const wall = (over = {}) => guestSeesTitleScreen({
    firebaseConfigured: true,
    user: null,
    needsOnboarding: false,
    hasFinishedSession: false,
    skippedToday: false,
    suppressInSession: false,
    ...over,
  });

  it('localDateKey is the local calendar day', () => {
    expect(localDateKey(new Date(2026, 0, 5))).toBe('2026-01-05');
    expect(GUEST_FIRST_SESSION_DONE_KEY).toBe('hanzi_guest_first_session_done');
    expect(GUEST_GATE_SKIPPED_KEY).toBe('hanzi_guest_gate_skipped');
  });

  it('SRS present but no finished session does not wall (teach-card-only reload)', () => {
    const save = { srsMap: { 'ni-you': { lastSeen: 1 } }, stats: { gamesPlayed: 0 } };
    expect(guestHasFirstStudy(save)).toBe(true);
    expect(guestHasFinishedSession({ save, finishedFlag: false })).toBe(false);
    expect(wall({ hasFinishedSession: false })).toBe(false);
    expect(guestHasFirstStudy({ srsMap: {} })).toBe(false);
    expect(guestHasFirstStudy({ hskLevels: [1], srsMap: {} })).toBe(false);
    expect(guestHasFirstStudy(null)).toBe(false);
  });

  it('a finished-session flag walls an unsigned guest', () => {
    expect(guestHasFinishedSession({ save: null, finishedFlag: true })).toBe(true);
    expect(wall({ hasFinishedSession: true })).toBe(true);
  });

  it('gamesPlayed > 0 counts as a finished session and walls', () => {
    const save = { srsMap: { 'ni-you': { lastSeen: 1 } }, stats: { gamesPlayed: 1 } };
    expect(guestHasFinishedSession({ save, finishedFlag: false })).toBe(true);
    expect(wall({ hasFinishedSession: guestHasFinishedSession({ save }) })).toBe(true);
  });

  it('skippedToday does not wall', () => {
    expect(guestSkippedGateToday({ skippedOn: '2026-10-20', today: '2026-10-20' })).toBe(true);
    expect(wall({ hasFinishedSession: true, skippedToday: true })).toBe(false);
  });

  it('a skip saved for yesterday does not count, so the wall returns', () => {
    expect(guestSkippedGateToday({ skippedOn: '2026-10-19', today: '2026-10-20' })).toBe(false);
    expect(wall({
      hasFinishedSession: true,
      skippedToday: guestSkippedGateToday({ skippedOn: '2026-10-19', today: '2026-10-20' }),
    })).toBe(true);
  });

  it('suppressInSession never walls, even after a finished session', () => {
    expect(wall({ hasFinishedSession: true, suppressInSession: true })).toBe(false);
    expect(wall({ hasFinishedSession: true, suppressInSession: false })).toBe(true);
  });

  it('needsOnboarding, signed-in, and no Firebase skip the wall', () => {
    expect(wall({ needsOnboarding: true, hasFinishedSession: true })).toBe(false);
    expect(wall({ user: { uid: 'u1' }, hasFinishedSession: true })).toBe(false);
    expect(wall({ firebaseConfigured: false, hasFinishedSession: true })).toBe(false);
  });

  it('returning learner with SRS never sees onboarding', () => {
    expect(computeNeedsOnboarding({
      onboarded: false,
      save: { srsMap: { 'ni-you': { lastSeen: 1 } }, hskLevels: null },
    })).toBe(false);
  });

  it('onboarded flag skips onboarding; hskLevels alone does not', () => {
    expect(computeNeedsOnboarding({
      onboarded: false,
      save: { srsMap: {}, hskLevels: [1] },
    })).toBe(true);
    expect(computeNeedsOnboarding({ onboarded: true, save: { srsMap: {} } })).toBe(false);
  });

  it('a true new guest still needs onboarding', () => {
    expect(computeNeedsOnboarding({ onboarded: false, save: { srsMap: {}, hskLevels: null } })).toBe(true);
    expect(computeNeedsOnboarding({ onboarded: false, save: null })).toBe(true);
  });

  it('appTourShellReady is false when the wall would show, true when skipped today', () => {
    expect(appTourShellReady({
      ...tourBase,
      hasFinishedSession: true,
      skippedToday: false,
    })).toBe(false);
    expect(appTourShellReady({
      ...tourBase,
      hasFinishedSession: true,
      skippedToday: true,
    })).toBe(true);
    expect(appTourShellReady({
      ...tourBase,
      hasFinishedSession: false,
      skippedToday: false,
    })).toBe(true);
  });

  it('non-empty srsMap means finish must not replaceSrsMap', () => {
    // Onboarding.finish gates replaceSrsMap behind !guestHasFirstStudy(save).
    expect(guestHasFirstStudy({ srsMap: { 'ni-you': { lastSeen: 1 } } })).toBe(true);
    expect(guestHasFirstStudy({ srsMap: {} })).toBe(false);
  });
});
