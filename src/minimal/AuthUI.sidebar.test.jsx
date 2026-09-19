/* @vitest-environment jsdom */
import './__testReactGlobal.js';
import React, { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';
import { SidebarAccount } from './AuthUI.jsx';

let container;
afterEach(() => {
  if (container) { container.remove(); container = null; }
});

function mount(node) {
  container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => { root.render(node); });
  return container;
}

describe('SidebarAccount', () => {
  it('offers Sign in with Google when signed out', () => {
    const onSignIn = vi.fn();
    const c = mount(
      <SidebarAccount authResolved user={null} onSignIn={onSignIn} onSignOut={vi.fn()} />,
    );
    const btn = c.querySelector('[data-testid="sidebar-google-signin"]');
    expect(btn).toBeTruthy();
    expect(btn.textContent).toMatch(/Sign in with Google/);
    expect(btn.style.minHeight === '44px' || getComputedStyle(btn).minHeight === '44px').toBe(true);
    act(() => { btn.click(); });
    expect(onSignIn).toHaveBeenCalledTimes(1);
  });

  it('shows the account and Sign out when signed in', () => {
    const onSignOut = vi.fn();
    const c = mount(
      <SidebarAccount
        authResolved
        user={{ displayName: 'Álvaro', email: 'a@x.com' }}
        onSignIn={vi.fn()}
        onSignOut={onSignOut}
      />,
    );
    expect(c.textContent).toContain('Álvaro');
    expect(c.querySelector('[data-testid="sidebar-google-signin"]')).toBeNull();
    const out = [...c.querySelectorAll('button')].find((b) => b.textContent.includes('Sign out'));
    expect(out).toBeTruthy();
    act(() => { out.click(); });
    expect(onSignOut).toHaveBeenCalledTimes(1);
  });
});
