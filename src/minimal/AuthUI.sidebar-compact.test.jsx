/* @vitest-environment jsdom */
// Desktop sidebar foot: signed in, the account shows as two icon buttons
// (avatar → profile/Settings, then sign out) in the same row as Feedback and
// Settings. Signed out, the compact form renders nothing.
import './__testReactGlobal.js';
import React, { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';
import { SidebarAccount } from './AuthUI.jsx';

let host; let root;
function render(el) {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root.render(el));
  return host;
}
afterEach(() => { act(() => root?.unmount()); host?.remove(); });

describe('SidebarAccount compact', () => {
  it('renders avatar and sign-out icon buttons for a signed-in user', () => {
    const onSignOut = vi.fn();
    const onOpenProfile = vi.fn();
    const c = render(
      <SidebarAccount compact user={{ displayName: 'Álvaro García' }} authResolved onSignOut={onSignOut} onOpenProfile={onOpenProfile} />,
    );
    const buttons = [...c.querySelectorAll('button.mn-sidebar-icon-btn')];
    expect(buttons.map((b) => b.getAttribute('aria-label'))).toEqual(['Account: Álvaro García', 'Sign out']);
    expect(c.querySelector('.mn-sidebar-avatar.is-initial').textContent).toBe('Á');
    act(() => buttons[0].click());
    expect(onOpenProfile).toHaveBeenCalledTimes(1);
    act(() => buttons[1].click());
    expect(onSignOut).toHaveBeenCalledTimes(1);
    // No visible text labels in the compact row.
    expect(c.textContent.trim()).toBe('Á');
  });

  it('renders nothing when signed out', () => {
    const c = render(<SidebarAccount compact user={null} authResolved />);
    expect(c.innerHTML).toBe('');
  });
});
