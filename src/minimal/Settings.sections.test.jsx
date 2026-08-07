/* @vitest-environment jsdom */
// Settings IA guard — the panel is a set of BOUNDED, foldable sections, not one
// flat scroll of every option. These tests pin the structure (headings present,
// rarely-used groups folded, the danger zone folded AND still type-to-confirm
// gated) plus the read-only cloud-sync readout in Account.
import './__testReactGlobal.js';
import React, { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';

vi.mock('../firebase', () => ({
  firebaseConfigured: true,
  deleteUserData: vi.fn(),
  restoreProgressServer: vi.fn(),
  getMyClasses: vi.fn(async () => []),
  updateUserProfilePreferences: vi.fn(async () => {}),
  saveToCloud: vi.fn(),
  loadFromCloud: vi.fn(),
}));

import Settings from './Settings.jsx';

let container;
afterEach(() => {
  if (container) { container.remove(); container = null; }
  try { localStorage.clear(); } catch { /* */ }
});

const USER = { uid: 'u1', email: 'learner@example.com', displayName: 'Learner' };

function renderSettings(props = {}) {
  container = document.createElement('div');
  container.className = 'mn-root';
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(<Settings onClose={vi.fn()} onChanged={vi.fn()} {...props} />);
  });
  return root;
}

const heads = () => [...container.querySelectorAll('.mn-set-head-btn')]
  .map((b) => b.textContent.trim());

const headBtn = (label) => [...container.querySelectorAll('.mn-set-head-btn')]
  .find((b) => b.textContent.trim() === label);

describe('Settings sections', () => {
  it('groups every concern under a bounded section header', () => {
    const root = renderSettings({ user: USER });
    expect(heads()).toEqual(expect.arrayContaining([
      'Account', 'Class', 'Appearance', 'Tea House · Yun', 'Help & about',
      'Study', 'Danger zone',
    ]));
    // No orphan option sits outside a section.
    expect(container.querySelectorAll('.mn-set-group').length).toBe(heads().length);
    act(() => root.unmount());
  });

  it('opens on the everyday sections and folds the rest away', () => {
    const root = renderSettings({ user: USER });
    const expanded = (label) => headBtn(label).getAttribute('aria-expanded');
    expect(expanded('Account')).toBe('true');
    expect(expanded('Appearance')).toBe('true');
    expect(expanded('Study')).toBe('true');
    expect(expanded('Tea House · Yun')).toBe('false');
    expect(expanded('Help & about')).toBe('false');
    expect(expanded('Class')).toBe('false');
    act(() => root.unmount());
  });

  it('keeps a folded section reachable in one tap', () => {
    const root = renderSettings({ user: USER });
    expect(container.textContent).not.toMatch(/Interests she can lean on/);
    act(() => { headBtn('Tea House · Yun').click(); });
    expect(container.textContent).toMatch(/Interests she can lean on/);
    act(() => root.unmount());
  });

  it('hides the wipe controls behind a folded danger zone', () => {
    const root = renderSettings({ user: USER });
    expect(container.querySelector('#mn-clear-confirm')).toBe(null);
    expect(headBtn('Danger zone').closest('.mn-set-group').className).toMatch(/is-danger/);

    act(() => { headBtn('Danger zone').click(); });
    const input = container.querySelector('#mn-clear-confirm');
    expect(input).toBeTruthy();
    // Still inert until the confirm word is typed — unchanged by the redesign.
    const clearBtn = [...container.querySelectorAll('button')]
      .find((b) => b.textContent.trim() === 'Clear all progress');
    expect(clearBtn.disabled).toBe(true);
    act(() => root.unmount());
  });

  it('shows the theme radio list and the study dials without unfolding', () => {
    const root = renderSettings({ user: USER, theme: 'dark' });
    expect(container.textContent).toMatch(/Auto/);
    expect(container.textContent).toMatch(/Cards per day/);
    expect(container.textContent).toMatch(/Cards per session/);
    expect(container.textContent).toMatch(/Manual status marks/);
    act(() => root.unmount());
  });

  it('folds the rank ladder behind a disclosure', () => {
    const root = renderSettings({ user: USER });
    expect(container.textContent).not.toMatch(/climb a ladder of ranks/);
    const toggle = [...container.querySelectorAll('button')]
      .find((b) => b.textContent.trim() === 'Show rank ladder');
    act(() => { toggle.click(); });
    expect(container.textContent).toMatch(/climb a ladder of ranks/);
    act(() => root.unmount());
  });

  it('surfaces cloud sync state for signed-in learners only', () => {
    const root = renderSettings({ user: USER });
    // Nothing pushed in this test process → the idle wording.
    expect(container.textContent).toMatch(/Nothing new to save yet/);
    act(() => root.unmount());

    const guest = renderSettings({ user: null });
    expect(container.textContent).not.toMatch(/Nothing new to save yet/);
    act(() => guest.unmount());
  });
});
