/* @vitest-environment jsdom */
import './__testReactGlobal.js';
import React, { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';

vi.mock('../firebase', () => ({ logEvent: vi.fn() }));
vi.mock('./audio.js', () => ({ speak: vi.fn() }));

import Characters from './Characters.jsx';

let container;
afterEach(() => {
  if (container) { container.remove(); container = null; }
  try { localStorage.clear(); } catch { /* */ }
});

function changeSelect(ariaLabel, value) {
  const sel = container.querySelector(`select[aria-label="${ariaLabel}"]`);
  expect(sel).toBeTruthy();
  act(() => {
    sel.value = String(value);
    sel.dispatchEvent(new Event('change', { bubbles: true }));
  });
  return sel;
}

function mount() {
  container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(
      <Characters snapshot={{ srsMap: {}, hsk: [1], studiedEverCount: 0 }} isDesktop />,
    );
  });
  return root;
}

describe('Characters empty filters', () => {
  it('offers Show all characters instead of a dead-end caption', () => {
    const root = mount();
    expect(container.querySelector('[data-testid="char-grid"]')?.childElementCount).toBeGreaterThan(0);
    changeSelect('Character status', 'learned');
    const empty = container.querySelector('[data-testid="char-empty"]');
    expect(empty).toBeTruthy();
    expect(empty.textContent).toMatch(/Nothing in this slice/);
    expect(empty.textContent).not.toMatch(/No characters in this filter/);
    const showAll = container.querySelector('[data-testid="char-show-all"]');
    expect(showAll).toBeTruthy();
    expect(getComputedStyle(showAll).height === '40px' || showAll.style.height === '40px').toBe(true);
    act(() => { showAll.click(); });
    expect(container.querySelector('[data-testid="char-empty"]')).toBeNull();
    expect(container.querySelector('[data-testid="char-grid"]')?.childElementCount).toBeGreaterThan(0);
    act(() => root.unmount());
  });
});
