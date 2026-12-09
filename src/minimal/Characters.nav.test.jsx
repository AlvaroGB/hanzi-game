/* @vitest-environment jsdom */
import './__testReactGlobal.js';
import React, { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';

vi.mock('../firebase', () => ({ logEvent: vi.fn() }));
vi.mock('./audio.js', () => ({ speak: vi.fn() }));

import Characters from './Characters.jsx';

let container;
let root;
afterEach(() => {
  if (root) {
    act(() => root.unmount());
    root = null;
  }
  if (container) {
    container.remove();
    container = null;
  }
  document.body.replaceChildren();
  try { localStorage.clear(); } catch { /* */ }
});

function mount() {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => {
    root.render(
      <Characters snapshot={{ srsMap: {}, hsk: [1], studiedEverCount: 0 }} isDesktop />,
    );
  });
  return root;
}

function press(key, target = document.body) {
  act(() => {
    target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
  });
}

function tile(char) {
  const grid = container.querySelector('[data-testid="char-grid"]');
  return [...grid.querySelectorAll('button')].find((button) => button.textContent.includes(char));
}

describe('Characters detail navigation and parts', () => {
  it('shows a large hanzi and moves with arrows inside the visible list', () => {
    mount();
    const first = container.querySelector('[data-testid="char-grid"] button');
    const second = container.querySelectorAll('[data-testid="char-grid"] button')[1];
    expect(first && second).toBeTruthy();
    const firstChar = first.textContent.trim()[0];
    const secondChar = second.textContent.trim()[0];
    act(() => { first.click(); });
    const hero = document.body.querySelector('[data-testid="char-detail-hanzi"]');
    expect(hero.textContent).toBe(firstChar);
    expect(hero.classList.contains('mn-char-hero')).toBe(true);

    press('ArrowRight');
    expect(document.body.querySelector('[data-testid="char-detail-hanzi"]').textContent).toBe(secondChar);

    press('ArrowLeft');
    expect(document.body.querySelector('[data-testid="char-detail-hanzi"]').textContent).toBe(firstChar);

    press('ArrowLeft');
    expect(document.body.querySelector('[data-testid="char-detail-hanzi"]').textContent).toBe(firstChar);
  });

  it('ignores arrows while typing and while the sheet is closed', () => {
    mount();
    press('ArrowRight');
    expect(document.body.querySelector('[data-testid="char-detail-hanzi"]')).toBeNull();

    act(() => { tile('好').click(); });
    expect(document.body.querySelector('[data-testid="char-detail-hanzi"]').textContent).toBe('好');
    const search = container.querySelector('input[aria-label="Search characters"]');
    press('ArrowRight', search);
    expect(document.body.querySelector('[data-testid="char-detail-hanzi"]').textContent).toBe('好');

    const writes = [];
    const original = localStorage.setItem.bind(localStorage);
    localStorage.setItem = (key, value) => {
      writes.push(key);
      return original(key, value);
    };
    press('ArrowRight');
    localStorage.setItem = original;
    expect(writes).toEqual([]);
  });

  it('opens a read-only parts panel for a shared component', () => {
    mount();
    act(() => { tile('好').click(); });
    const part = document.body.querySelector('[data-part="女"]');
    expect(part).toBeTruthy();
    expect(part.textContent).toMatch(/女/);
    act(() => { part.click(); });
    const panel = document.body.querySelector('[data-testid="char-parts-shared"]');
    expect(panel).toBeTruthy();
    expect(panel.textContent).toMatch(/in your characters \(0\)/);
    expect(panel.textContent).toMatch(/more on the map to learn/);
    expect(document.body.querySelector('[data-testid="char-parts-credit"]').textContent)
      .toMatch(/Make Me a Hanzi \(LGPL\)/);
    expect(document.body.querySelector('[data-part="氵"]')).toBeNull();
  });

  it('shows 氵 = 水 on 汉', () => {
    mount();
    const hsk = container.querySelector('select[aria-label="HSK level"]');
    act(() => {
      hsk.value = 'all';
      hsk.dispatchEvent(new Event('change', { bubbles: true }));
    });
    const search = container.querySelector('input[aria-label="Search characters"]');
    act(() => {
      const tracker = search._valueTracker;
      if (tracker) tracker.setValue('');
      search.value = '汉';
      search.dispatchEvent(new Event('input', { bubbles: true }));
    });
    const han = tile('汉');
    expect(han).toBeTruthy();
    act(() => { han.click(); });
    const water = document.body.querySelector('[data-part="氵"]');
    expect(water).toBeTruthy();
    expect(water.textContent).toContain('= 水');
    expect(water.textContent).toMatch(/water/i);
  });
});
