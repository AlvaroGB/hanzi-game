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
  it('shows the brand, the mandatory-sign-in framing and both sign-in buttons', () => {
    const c = render({ onSignIn: () => {}, signingIn: false, authError: null, isDesktop: true });
    expect(c.textContent).toContain('Hanzi Samurai');
    expect(c.textContent).toContain('汉字侠');
    expect(c.textContent).toContain('Sign in to start learning.');
    expect(c.textContent).toContain('Sign in with Google');
    // Apple is offered alongside Google via the shared SignInButton.
    expect(c.textContent).toContain('Sign in with Apple');
  });

  it('fires onSignIn when the Google button is clicked', () => {
    const onSignIn = vi.fn();
    const c = render({ onSignIn, signingIn: false, authError: null, isDesktop: false });
    const btn = [...c.querySelectorAll('button')].find(b => /Sign in with Google/.test(b.textContent));
    act(() => { btn.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
    expect(onSignIn).toHaveBeenCalledTimes(1);
  });

  it('offers a distinct Apple button that does not fire the Google handler', () => {
    const onSignIn = vi.fn();
    const c = render({ onSignIn, signingIn: false, authError: null, isDesktop: false });
    const appleBtn = [...c.querySelectorAll('button')].find(b => /Sign in with Apple/.test(b.textContent));
    expect(appleBtn).toBeTruthy();
    // Apple owns its own flow (signInWithApple), so it must not call onSignIn.
    act(() => { appleBtn.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
    expect(onSignIn).not.toHaveBeenCalled();
  });

  it('shows the Apple button visibly disabled while apple sign-in is not yet live', () => {
    // APPLE_SIGNIN_ENABLED is false until the Apple/Firebase console side is
    // configured; the button must render disabled with a "coming soon" note so
    // users can't tap into an operation-not-allowed error.
    const c = render({ onSignIn: () => {}, signingIn: false, authError: null, isDesktop: true });
    const appleBtn = [...c.querySelectorAll('button')].find(b => /Sign in with Apple/.test(b.textContent));
    expect(appleBtn).toBeTruthy();
    expect(appleBtn.disabled).toBe(true);
    expect(c.textContent).toContain('Coming soon');
  });

  it('surfaces authError in a polite live region', () => {
    const c = render({ onSignIn: () => {}, signingIn: false, authError: 'Sign-in failed. Try again.', isDesktop: true });
    // Both the Apple button and the title screen expose their own polite live
    // regions, so assert the authError lands in one of them (not that it's first).
    const regions = [...c.querySelectorAll('[aria-live="polite"]')];
    expect(regions.length).toBeGreaterThan(0);
    expect(regions.some(r => r.textContent.includes('Sign-in failed. Try again.'))).toBe(true);
  });
});
