/* @vitest-environment jsdom */
import './__testReactGlobal.js';
import React, { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';
import Settings from './Settings.jsx';
import { MEANING_OVERRIDES_KEY, countMeaningOverrides } from './meaningOverrides.js';

vi.mock('../firebase', () => ({
  firebaseConfigured: true,
  auth: { currentUser: null },
  deleteUserData: vi.fn(),
  restoreProgressServer: vi.fn(),
  getMyClasses: vi.fn(async () => []),
  updateUserProfilePreferences: vi.fn(async () => {}),
  saveToCloud: vi.fn(),
  loadFromCloud: vi.fn(),
}));

let container;
afterEach(() => {
  if (container) { container.remove(); container = null; }
  try { localStorage.clear(); } catch { /* */ }
  vi.useRealTimers();
});

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
});

function seedOverrides(n = 2) {
  const meanings = {};
  for (let i = 1; i <= n; i += 1) {
    meanings[String(i)] = { status: i % 2 ? 'seen' : 'learning', updatedAt: i };
  }
  localStorage.setItem(MEANING_OVERRIDES_KEY, JSON.stringify({
    version: 2,
    meanings,
    prefs: { showOverrides: true },
  }));
}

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

describe('Settings — Clear all manual marks confirmation', () => {
  it('first tap opens confirm (does not clear), and confirm clears after delay', () => {
    seedOverrides(2);
    expect(countMeaningOverrides()).toBe(2);
    const root = renderSettings({ user: { uid: 'u1' } });

    // The button is visible with the current count.
    const clearBtn = [...container.querySelectorAll('button')]
      .find((b) => b.textContent.trim().startsWith('Clear all marks'));
    expect(clearBtn).toBeTruthy();
    expect(clearBtn.textContent).toMatch(/Clear all marks \(2\)/);

    // First tap: opens confirm dialog; nothing cleared yet.
    act(() => { clearBtn.click(); });
    const confirm = [...container.querySelectorAll('button')]
      .find((b) => b.textContent.trim() === 'Clear marks');
    const cancel = [...container.querySelectorAll('button')]
      .find((b) => b.textContent.trim() === 'Cancel');
    expect(confirm).toBeTruthy();
    expect(cancel).toBeTruthy();

    // Immediate confirm within the fat-finger window should not clear.
    act(() => { confirm.click(); });
    expect(countMeaningOverrides()).toBe(2);

    // Advance time beyond the arm window and confirm again — now it clears.
    vi.setSystemTime(new Date(Date.now() + 1000));
    act(() => { confirm.click(); });
    expect(countMeaningOverrides()).toBe(0);

    // The success message surfaces after clearing.
    expect(container.textContent).toMatch(/Cleared 2 marks\./);

    act(() => root.unmount());
  });
});

