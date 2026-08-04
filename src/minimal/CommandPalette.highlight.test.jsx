/* @vitest-environment jsdom */
// Regression guard for the stale keyboard-highlight bug (bug-hunt #15).
//
// The palette's keyboard highlight (`hover`) used to reset only when the result
// LIST LENGTH changed. Two different queries can produce the same number of
// results, so the old index survived — and pressing Enter opened whatever item
// still sat at that stale index rather than the one the list visually shows as
// highlighted. The fix resets the highlight whenever the query (and therefore
// the result set) changes, so a fresh result set always starts at index 0.
import './__testReactGlobal.js';
import React, { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';

vi.mock('./audio.js', () => ({ speak: vi.fn() }));

import CommandPalette from './CommandPalette.jsx';

let container;
let root;

beforeEach(() => {
  // jsdom doesn't implement scrollIntoView; the palette calls it on hover change.
  window.HTMLElement.prototype.scrollIntoView = () => {};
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

function render(props = {}) {
  act(() => {
    root.render(
      <CommandPalette
        open
        onClose={() => {}}
        onAction={() => {}}
        onPickWord={() => {}}
        {...props}
      />,
    );
  });
}

// The active row is the one carrying the accent background (Row `active` prop).
// We detect it by the data-i of the row whose inline background isn't
// 'transparent'. Simpler + more robust: read which data-i the component treats
// as hovered by checking the accent bar opacity via style — but the cleanest
// public signal is the input value + which row Enter would choose. We assert on
// the highlighted row's data-i by reading the styled background token.
function activeRowIndex() {
  const rows = container.querySelectorAll('[data-i]');
  for (const r of rows) {
    const bg = r.style.background || '';
    // active rows use color-mix(...accent 13%...); inactive use 'transparent'
    if (bg && bg !== 'transparent') return Number(r.getAttribute('data-i'));
  }
  return -1;
}

function typeQuery(value) {
  const input = container.querySelector('input');
  act(() => {
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    setter.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

function pressArrowDown() {
  const panel = container.querySelector('.mn-cmdk-panel');
  act(() => {
    panel.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
  });
}

describe('CommandPalette keyboard highlight reset', () => {
  it('starts with the first item highlighted', () => {
    render();
    expect(activeRowIndex()).toBe(0);
  });

  it('resets the highlight to 0 when the query changes to a DIFFERENT same-length result set', () => {
    render();
    // "water" and "love" each match exactly 3 vocab words and no actions, so both
    // flat result lists have length 3. This is the exact shape the old bug missed:
    // a length-only reset would NOT fire on the "water" -> "love" transition.
    typeQuery('water');
    // Move the highlight to the last of the three results.
    pressArrowDown();
    pressArrowDown();
    expect(activeRowIndex()).toBe(2);

    // Switch to the other 3-result query. The highlight MUST reset to the first
    // row — otherwise Enter would open the third "love" result while row 0 is
    // what the user sees at the top.
    typeQuery('love');
    expect(activeRowIndex()).toBe(0);
  });

  it('resets the highlight when clearing the query back to the full list', () => {
    render();
    typeQuery('Meanings');
    expect(activeRowIndex()).toBe(0);
    // Back to empty query -> full action list; highlight must be 0, not stale.
    typeQuery('');
    expect(activeRowIndex()).toBe(0);
  });
});
