/* @vitest-environment jsdom */
// Mobile chrome contract: inventory tabs must not pin multi-row filter walls.
import './__testReactGlobal.js';
import React, { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';

import Library from './Library.jsx';
import Characters from './Characters.jsx';
import Sounds from './Sounds.jsx';

let container;
beforeEach(() => {
  try { localStorage.clear(); } catch { /* */ }
  // Portal target for filter sheets
  const root = document.createElement('div');
  root.className = 'mn-root';
  document.body.appendChild(root);
});
afterEach(() => {
  if (container) { container.remove(); container = null; }
  document.querySelectorAll('.mn-root').forEach((el) => el.remove());
});

function mount(node) {
  container = document.createElement('div');
  document.body.appendChild(container);
  const r = createRoot(container);
  act(() => { r.render(node); });
  return container;
}

const emptySnap = { srsMap: {}, hsk: [1], studiedEverCount: 0, itemsStudied: 0 };

describe('Library mobile chrome', () => {
  it('shows Filters button and keeps HSK/status pills out of pinned chrome', () => {
    const c = mount(<Library snapshot={emptySnap} isDesktop={false} />);
    const chrome = c.querySelector('.mn-lib-chrome');
    expect(chrome).toBeTruthy();
    expect(chrome.querySelector('[data-testid="lib-filters-btn"]')).toBeTruthy();
    expect(chrome.textContent).toMatch(/Filters/);
    // Status lifecycle labels live in the sheet, not the slim bar.
    expect(chrome.textContent).not.toMatch(/Not yet/);
    expect(chrome.textContent).not.toMatch(/Mastered/);
    // HSK band is sheet-only on mobile.
    const hskGroup = chrome.querySelector('[aria-label="HSK level"]');
    expect(hskGroup).toBeNull();
  });
});

describe('Characters mobile chrome', () => {
  it('shows Filters and keeps status pills / selects out of pinned chrome', () => {
    const c = mount(<Characters snapshot={emptySnap} isDesktop={false} />);
    const chrome = c.querySelector('.mn-inv-chrome');
    expect(chrome).toBeTruthy();
    expect(chrome.querySelector('[data-testid="char-filters-btn"]')).toBeTruthy();
    expect(chrome.querySelector('select')).toBeNull();
    expect(chrome.textContent).not.toMatch(/Not known/);
    expect(chrome.textContent).not.toMatch(/Learning \(/);
    expect(c.querySelector('[data-testid="char-grid"]')).toBeTruthy();
  });
});

describe('Sounds mobile chrome', () => {
  it('keeps the map column and collapses the ear rail into a sheet control', () => {
    const c = mount(<Sounds isDesktop={false} onToneGym={vi.fn()} />);
    expect(c.querySelector('.mn-sounds-map-col')).toBeTruthy();
    expect(c.querySelector('.mn-sounds-map-stage')).toBeTruthy();
    // Full rail is desktop-only; mobile uses Ear button → sheet.
    expect(c.querySelector('.mn-inv-rail')).toBeNull();
    expect(c.querySelector('[data-testid="sounds-ear-btn"]')).toBeTruthy();
  });
});
