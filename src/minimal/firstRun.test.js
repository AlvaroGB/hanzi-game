import { describe, expect, it } from 'vitest';
import {
  guestHasFirstStudy,
  guestSeesTitleScreen,
  appTourShellReady,
  computeNeedsOnboarding,
} from './firstRun.js';

describe('firstRun helpers', () => {
  const wall = (over = {}) => guestSeesTitleScreen({
    firebaseConfigured: true,
    user: null,
    needsOnboarding: false,
    hasFirstStudy: false,
    ...over,
  });

  it('guest never hits TitleScreen before first study', () => {
    expect(wall()).toBe(false);
    expect(guestHasFirstStudy({ srsMap: {} })).toBe(false);
    expect(guestHasFirstStudy({ hskLevels: [1], srsMap: {} })).toBe(false);
    expect(guestHasFirstStudy(null)).toBe(false);
  });

  it('guest with SRS progress does hit TitleScreen when unsigned', () => {
    expect(wall({ hasFirstStudy: true })).toBe(true);
    expect(guestHasFirstStudy({ srsMap: { 'ni-you': { lastSeen: 1 } } })).toBe(true);
  });

  it('needsOnboarding, signed-in, and no Firebase skip the wall', () => {
    expect(wall({ needsOnboarding: true })).toBe(false);
    expect(wall({ needsOnboarding: true, hasFirstStudy: true })).toBe(false);
    expect(wall({ user: { uid: 'u1' }, hasFirstStudy: true })).toBe(false);
    expect(wall({ firebaseConfigured: false, hasFirstStudy: true })).toBe(false);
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

  it('appTourShellReady is false when TitleScreen would mount', () => {
    expect(appTourShellReady({
      needsOnboarding: false,
      firebaseConfigured: true,
      authResolved: true,
      finishingSignIn: false,
      user: null,
      hasFirstStudy: true,
      sessionActive: false,
    })).toBe(false);
    expect(appTourShellReady({
      needsOnboarding: false,
      firebaseConfigured: true,
      authResolved: true,
      finishingSignIn: false,
      user: null,
      hasFirstStudy: false,
      sessionActive: false,
    })).toBe(true);
  });

  it('non-empty srsMap means finish must not replaceSrsMap', () => {
    // Onboarding.finish gates replaceSrsMap behind !guestHasFirstStudy(save).
    expect(guestHasFirstStudy({ srsMap: { 'ni-you': { lastSeen: 1 } } })).toBe(true);
    expect(guestHasFirstStudy({ srsMap: {} })).toBe(false);
  });

  it('first-run carve-out: in-session Today after first card does not wall', () => {
    expect(wall({ hasFirstStudy: true, suppressInSession: true })).toBe(false);
  });

  it('returning guest cold-start still walls (no in-session suppress)', () => {
    expect(wall({ hasFirstStudy: true, suppressInSession: false })).toBe(true);
  });
});
