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
  it('shows the brand, the mandatory-sign-in framing and the Google button', () => {
    const c = render({ onSignIn: () => {}, signingIn: false, authError: null, isDesktop: true });
    expect(c.textContent).toContain('Hanzi Samurai');
    expect(c.textContent).toContain('汉字侠');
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
