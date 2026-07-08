/* @vitest-environment jsdom */
// Behavioural coverage for the shared list-navigation hook: ↑↓ + j/k movement,
// Home/End, Enter activation, the -1 (no-selection) start, the text-field guard,
// and the ⌘/Ctrl chord bail.
import '../__testReactGlobal.js';
import React, { act, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';
import { useListNav } from './useListNav.js';

let container;
let root;

beforeEach(() => {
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

const ITEMS = ['a', 'b', 'c', 'd'];

// A tiny harness: renders the current index into a readable node and exposes the
// activation log via a data attribute, driven entirely by useListNav.
function Harness({ enabled = true, startIndex = 0, onActivate, withInput = false }) {
  const [index, setIndex] = useState(startIndex);
  useListNav({
    items: ITEMS,
    index,
    setIndex,
    enabled,
    onActivate,
    getRowEl: () => null,
  });
  return (
    <div>
      {withInput && <input data-testid="field" />}
      <span data-testid="idx">{index}</span>
    </div>
  );
}

function render(props = {}) {
  act(() => { root.render(<Harness {...props} />); });
}

function idx() {
  return Number(container.querySelector('[data-testid="idx"]').textContent);
}

function press(key, init = {}) {
  act(() => {
    (init.target || window).dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, ...init }));
  });
}

describe('useListNav movement', () => {
  it('ArrowDown / ArrowUp move and clamp at the ends', () => {
    render();
    expect(idx()).toBe(0);
    press('ArrowDown'); expect(idx()).toBe(1);
    press('ArrowDown'); expect(idx()).toBe(2);
    press('ArrowUp');   expect(idx()).toBe(1);
    press('ArrowUp');   expect(idx()).toBe(0);
    press('ArrowUp');   expect(idx()).toBe(0); // clamped
  });

  it('j / k mirror ArrowDown / ArrowUp', () => {
    render();
    press('j'); expect(idx()).toBe(1);
    press('j'); expect(idx()).toBe(2);
    press('k'); expect(idx()).toBe(1);
  });

  it('Home / End jump to the first / last item', () => {
    render({ startIndex: 1 });
    press('End');  expect(idx()).toBe(ITEMS.length - 1);
    press('Home'); expect(idx()).toBe(0);
  });

  it('the first movement key selects item 0 when nothing is highlighted (-1)', () => {
    render({ startIndex: -1 });
    expect(idx()).toBe(-1);
    press('ArrowDown');
    expect(idx()).toBe(0);
  });
});

describe('useListNav activation', () => {
  it('Enter fires onActivate with the highlighted item', () => {
    const onActivate = vi.fn();
    render({ startIndex: 2, onActivate });
    press('Enter');
    expect(onActivate).toHaveBeenCalledTimes(1);
    expect(onActivate).toHaveBeenCalledWith('c', 2);
  });

  it('Enter does nothing when there is no selection (-1)', () => {
    const onActivate = vi.fn();
    render({ startIndex: -1, onActivate });
    press('Enter');
    expect(onActivate).not.toHaveBeenCalled();
  });
});

describe('useListNav guards', () => {
  it('ignores keys while a text field is focused (target is an input)', () => {
    render({ withInput: true });
    const field = container.querySelector('[data-testid="field"]');
    press('ArrowDown', { target: field });
    expect(idx()).toBe(0); // unchanged
  });

  it('never hijacks a ⌘/Ctrl chord', () => {
    render();
    press('ArrowDown', { metaKey: true });
    expect(idx()).toBe(0);
    press('ArrowDown', { ctrlKey: true });
    expect(idx()).toBe(0);
  });

  it('does nothing when disabled', () => {
    render({ enabled: false });
    press('ArrowDown');
    expect(idx()).toBe(0);
  });
});
