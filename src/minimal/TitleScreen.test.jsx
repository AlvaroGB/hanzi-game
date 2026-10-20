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
import {
  guestHasFirstStudy,
  guestHasFinishedSession,
  guestSkippedGateToday,
  guestSeesTitleScreen,
  appTourShellReady,
  computeNeedsOnboarding,
  localDateKey,
} from './firstRun.js';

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
    expect(c.textContent).not.toContain('Continue as guest');
    expect(c.querySelector('[data-testid="title-continue-guest"]')).toBeNull();
  });

  it('offers continue-as-guest copy and calls onContinueGuest once', () => {
    const onContinueGuest = vi.fn();
    const onSignIn = vi.fn();
    const c = render({ onSignIn, signingIn: false, authError: null, isDesktop: false, onContinueGuest });
    expect(c.textContent).toContain('Your progress is saved on this device.');
    expect(c.textContent).toContain('Sign in to keep it safe across devices.');
    expect(c.textContent).toContain('Sign in with Google');
    expect(c.textContent).toContain('Continue as guest');
    expect(c.textContent).not.toContain('Sign in to start learning.');
    const progress = [...c.querySelectorAll('.mn-callout')].find((el) => el.textContent.includes('Your progress is saved'));
    const cross = [...c.querySelectorAll('.mn-callout')].find((el) => el.textContent.includes('Sign in to keep it safe'));
    expect(progress.style.color).toBe('var(--mn-text)');
    expect(cross.style.color).toBe('var(--mn-text-2)');
    const mark = c.querySelector('.mn-brand-mark');
    expect(mark.style.getPropertyValue('--brand-size')).toBe('88px');
    const btn = c.querySelector('[data-testid="title-continue-guest"]');
    expect(btn).toBeTruthy();
    expect(btn.getAttribute('type')).toBe('button');
    expect(btn.className).toContain('mn-pressable');
    expect(btn.style.minHeight).toBe('44px');
    expect(btn.style.width).toBe('100%');
    expect(btn.style.backgroundColor).toBe('transparent');
    expect(btn.style.color).toBe('var(--mn-tint)');
    const buttons = [...c.querySelectorAll('button')];
    expect(buttons.indexOf(btn)).toBeGreaterThan(buttons.findIndex((b) => /Sign in with Google/.test(b.textContent)));
    act(() => { btn.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
    expect(onContinueGuest).toHaveBeenCalledTimes(1);
    expect(onSignIn).not.toHaveBeenCalled();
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
    hasFinishedSession: false,
    skippedToday: false,
    suppressInSession: false,
    ...over,
  });

  it('does not wall a teach-card-only reload (SRS present, session not finished)', () => {
    const save = { srsMap: { 'w:1': { easiness: 2.5 } }, stats: { gamesPlayed: 0 } };
    expect(guestHasFirstStudy(save)).toBe(true);
    expect(guestHasFinishedSession({ save, finishedFlag: false })).toBe(false);
    expect(wall({ hasFinishedSession: false })).toBe(false);
    expect(guestHasFirstStudy({ srsMap: {} })).toBe(false);
    expect(guestHasFirstStudy({ hskLevels: [1], srsMap: {} })).toBe(false);
  });

  it('walls after a finished session, including gamesPlayed > 0', () => {
    expect(guestHasFinishedSession({ save: null, finishedFlag: true })).toBe(true);
    expect(wall({ hasFinishedSession: true })).toBe(true);
    const save = { stats: { gamesPlayed: 2 } };
    expect(guestHasFinishedSession({ save, finishedFlag: false })).toBe(true);
    expect(wall({ hasFinishedSession: guestHasFinishedSession({ save }) })).toBe(true);
  });

  it('skipped today hides the wall; a yesterday skip does not', () => {
    expect(wall({ hasFinishedSession: true, skippedToday: true })).toBe(false);
    expect(guestSkippedGateToday({ skippedOn: '2026-10-19', today: '2026-10-20' })).toBe(false);
    expect(wall({
      hasFinishedSession: true,
      skippedToday: guestSkippedGateToday({ skippedOn: '2026-10-19', today: '2026-10-20' }),
    })).toBe(true);
    expect(localDateKey(new Date(2026, 0, 5))).toBe('2026-01-05');
  });

  it('suppressInSession never walls', () => {
    expect(wall({ hasFinishedSession: true, suppressInSession: true })).toBe(false);
  });

  it('never walls during onboarding or when signed in or without Firebase', () => {
    expect(wall({ needsOnboarding: true, hasFinishedSession: true })).toBe(false);
    expect(wall({ user: { uid: 'u1' }, hasFinishedSession: true })).toBe(false);
    expect(wall({ firebaseConfigured: false, hasFinishedSession: true })).toBe(false);
  });

  it('does not consume a pending tour while TitleScreen would unmount AppTour', () => {
    const base = {
      needsOnboarding: false,
      firebaseConfigured: true,
      authResolved: true,
      finishingSignIn: false,
      user: null,
      sessionActive: false,
    };
    expect(appTourShellReady({
      ...base,
      hasFinishedSession: true,
      skippedToday: false,
    })).toBe(false);
    expect(appTourShellReady({
      ...base,
      hasFinishedSession: true,
      skippedToday: true,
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

  it('hskLevels alone does not skip onboarding', () => {
    expect(computeNeedsOnboarding({
      onboarded: false,
      save: { srsMap: {}, hskLevels: [1] },
    })).toBe(true);
  });

  it('onboarded flag skips onboarding even with an empty save', () => {
    expect(computeNeedsOnboarding({ onboarded: true, save: { srsMap: {} } })).toBe(false);
  });

  it('a true new guest still needs onboarding', () => {
    expect(computeNeedsOnboarding({ onboarded: false, save: { srsMap: {}, hskLevels: null } })).toBe(true);
    expect(computeNeedsOnboarding({ onboarded: false, save: null })).toBe(true);
  });
});
