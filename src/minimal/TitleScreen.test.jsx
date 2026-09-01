/* @vitest-environment jsdom */
// Guard for the hard sign-in gate's title screen. TitleScreen is purely
// presentational — it must mount cleanly, show the brand + the mandatory-sign-in
// framing + the Google button, fire onSignIn on click, and surface authError in
// a polite live region. (The gate wiring in MinimalApp is what decides WHEN this
// renders; here we just prove the surface itself is sound.)
import './__testReactGlobal.js';
import React, { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';

import TitleScreen from './TitleScreen.jsx';
import { guestHasFirstStudy, guestSeesTitleScreen, appTourShellReady, computeNeedsOnboarding } from './firstRun.js';

let container;
afterEach(() => {
  if (container) { container.remove(); container = null; }
});

function render(props) {
  container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => { root.render(<TitleScreen {...props} />); });
  return container;
}

describe('TitleScreen (hard sign-in gate)', () => {
  it('shows the brand, the mandatory-sign-in framing and the Google button', () => {
    const c = render({ onSignIn: () => {}, signingIn: false, authError: null, isDesktop: true });
    expect(c.textContent).toContain('DuōMiàn');
    expect(c.textContent).toContain('多面');
    expect(c.textContent).toContain('Sign in to start learning.');
    expect(c.textContent).toContain('Sign in with Google');
  });

  it('fires onSignIn when the button is clicked', () => {
    const onSignIn = vi.fn();
    const c = render({ onSignIn, signingIn: false, authError: null, isDesktop: false });
    const btn = [...c.querySelectorAll('button')].find(b => /Sign in with Google/.test(b.textContent));
    act(() => { btn.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
    expect(onSignIn).toHaveBeenCalledTimes(1);
  });

  it('surfaces authError in a polite live region', () => {
    const c = render({ onSignIn: () => {}, signingIn: false, authError: 'Sign-in failed. Try again.', isDesktop: true });
    const live = c.querySelector('[aria-live="polite"]');
    expect(live).toBeTruthy();
    expect(live.textContent).toContain('Sign-in failed. Try again.');
  });
});

describe('guest first-run vs TitleScreen', () => {
  const wall = (over = {}) => guestSeesTitleScreen({
    firebaseConfigured: true,
    user: null,
    needsOnboarding: false,
    hasFirstStudy: false,
    ...over,
  });

  it('does not wall an onboarded guest before first study', () => {
    expect(wall()).toBe(false);
    expect(guestHasFirstStudy({ srsMap: {} })).toBe(false);
    expect(guestHasFirstStudy({ hskLevels: [1], srsMap: {} })).toBe(false);
  });

  it('walls a signed-out guest after they have SRS progress', () => {
    expect(wall({ hasFirstStudy: true })).toBe(true);
    expect(guestHasFirstStudy({ srsMap: { 'w:1': { easiness: 2.5 } } })).toBe(true);
  });

  it('never walls during onboarding or when signed in or without Firebase', () => {
    expect(wall({ needsOnboarding: true })).toBe(false);
    expect(wall({ needsOnboarding: true, hasFirstStudy: true })).toBe(false);
    expect(wall({ user: { uid: 'u1' }, hasFirstStudy: true })).toBe(false);
    expect(wall({ firebaseConfigured: false, hasFirstStudy: true })).toBe(false);
  });

  it('does not consume a pending tour while TitleScreen would unmount AppTour', () => {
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
});

describe('computeNeedsOnboarding', () => {
  it('returning learner with SRS never sees onboarding', () => {
    expect(computeNeedsOnboarding({
      onboarded: false,
      save: { srsMap: { 'ni-you': { lastSeen: 1 } }, hskLevels: null },
    })).toBe(false);
  });

  it('returning learner with hskLevels skips onboarding', () => {
    expect(computeNeedsOnboarding({
      onboarded: false,
      save: { srsMap: {}, hskLevels: [1] },
    })).toBe(false);
  });

  it('onboarded flag skips onboarding even with an empty save', () => {
    expect(computeNeedsOnboarding({ onboarded: true, save: { srsMap: {} } })).toBe(false);
  });

  it('a true new guest still needs onboarding', () => {
    expect(computeNeedsOnboarding({ onboarded: false, save: { srsMap: {}, hskLevels: null } })).toBe(true);
    expect(computeNeedsOnboarding({ onboarded: false, save: null })).toBe(true);
  });
});
