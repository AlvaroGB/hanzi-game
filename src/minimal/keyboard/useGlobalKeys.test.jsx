/* @vitest-environment jsdom */
// Behavioural coverage for the app-shell keyboard handler: tab digits, `?`, `/`,
// `,`, the Esc ladder, and — critically — the precedence guards (suspend during
// a session/modal, the text-field guard, and the ⌘/Ctrl chord bail).
import '../__testReactGlobal.js';
import React, { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';
import { useGlobalKeys } from './useGlobalKeys.js';

let container;
let root;

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => { root?.unmount(); });
  container?.remove();
  container = null;
  root = null;
});

const TABS = ['home', 'library', 'tales', 'teahouse', 'stats'];

function mount(overrides = {}) {
  const cb = {
    onSelectTab: vi.fn(),
    onSearch: vi.fn(),
    onOpenSettings: vi.fn(),
    onShowShortcuts: vi.fn(),
    onEscape: vi.fn(),
    onSpace: vi.fn(),
  };
  function Harness() {
    useGlobalKeys({
      enabled: true,
      suspended: false,
      tabs: TABS,
      activeTab: 'home',
      ...cb,
      ...overrides,
    });
    return null;
  }
  act(() => { root.render(<Harness />); });
  return cb;
}

function press(key, init = {}) {
  act(() => {
    (init.target || window).dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, ...init }));
  });
}

describe('useGlobalKeys tab digits', () => {
  it('maps 1..N to the visible tabs in order', () => {
    const cb = mount();
    press('2');
    expect(cb.onSelectTab).toHaveBeenCalledWith('library');
    press('5');
    expect(cb.onSelectTab).toHaveBeenCalledWith('stats');
  });

  it('does not re-select the already-active tab', () => {
    const cb = mount({ activeTab: 'home' });
    press('1'); // home is already active
    expect(cb.onSelectTab).not.toHaveBeenCalled();
  });

  it('ignores a digit past the end of the tab list', () => {
    const cb = mount();
    press('9');
    expect(cb.onSelectTab).not.toHaveBeenCalled();
  });
});

describe('useGlobalKeys single keys', () => {
  it('? opens the shortcuts overlay', () => {
    const cb = mount();
    press('?', { shiftKey: true }); // `?` is Shift+/ — Shift must NOT bail
    expect(cb.onShowShortcuts).toHaveBeenCalledTimes(1);
  });

  it('/ triggers search', () => {
    const cb = mount();
    press('/');
    expect(cb.onSearch).toHaveBeenCalledTimes(1);
  });

  it(', opens Settings', () => {
    const cb = mount();
    press(',');
    expect(cb.onOpenSettings).toHaveBeenCalledTimes(1);
  });

  it('Escape runs the app-shell rung', () => {
    const cb = mount();
    press('Escape');
    expect(cb.onEscape).toHaveBeenCalledTimes(1);
  });
});

describe('useGlobalKeys Space', () => {
  it('runs the context action when nothing is focused', () => {
    const cb = mount();
    press(' ');
    expect(cb.onSpace).toHaveBeenCalledTimes(1);
  });

  it('leaves Space alone while typing in a text field', () => {
    const cb = mount();
    const input = document.createElement('input');
    container.appendChild(input);
    input.focus();
    press(' ', { target: input });
    expect(cb.onSpace).not.toHaveBeenCalled();
    input.remove();
  });

  it('defers to a KEYBOARD-focused button (Space must still activate it)', () => {
    const cb = mount();
    const btn = document.createElement('button');
    container.appendChild(btn);
    btn.focus();
    btn.matches = vi.fn(() => true); // simulate :focus-visible
    press(' ', { target: btn });
    expect(cb.onSpace).not.toHaveBeenCalled();
    btn.remove();
  });

  it('runs the context action over focus merely lingering from a mouse click', () => {
    // Browsers keep focus on a button after a click but it is NOT
    // :focus-visible — the Space context action must still fire, or one tap
    // on a nav button kills the "Space starts Smart Mix" shortcut.
    const cb = mount();
    const btn = document.createElement('button');
    container.appendChild(btn);
    btn.focus();
    btn.matches = vi.fn(() => false); // click-focus: not :focus-visible
    press(' ', { target: btn });
    expect(cb.onSpace).toHaveBeenCalledTimes(1);
    btn.remove();
  });
});

describe('useGlobalKeys precedence guards', () => {
  it('stands down entirely while suspended (session or modal open)', () => {
    const cb = mount({ suspended: true });
    press('2');
    press('?', { shiftKey: true });
    press('/');
    press('Escape');
    expect(cb.onSelectTab).not.toHaveBeenCalled();
    expect(cb.onShowShortcuts).not.toHaveBeenCalled();
    expect(cb.onSearch).not.toHaveBeenCalled();
    expect(cb.onEscape).not.toHaveBeenCalled();
  });

  it('ignores keys while typing in a text field', () => {
    const cb = mount();
    const input = document.createElement('input');
    container.appendChild(input);
    press('2', { target: input });
    press('/', { target: input });
    expect(cb.onSelectTab).not.toHaveBeenCalled();
    expect(cb.onSearch).not.toHaveBeenCalled();
  });

  it('never hijacks a ⌘/Ctrl chord (e.g. Ctrl+2, ⌘,)', () => {
    const cb = mount();
    press('2', { ctrlKey: true });
    press(',', { metaKey: true });
    expect(cb.onSelectTab).not.toHaveBeenCalled();
    expect(cb.onOpenSettings).not.toHaveBeenCalled();
  });

  it('does nothing when not enabled (mobile / onboarding)', () => {
    const cb = mount({ enabled: false });
    press('2');
    expect(cb.onSelectTab).not.toHaveBeenCalled();
  });
});
