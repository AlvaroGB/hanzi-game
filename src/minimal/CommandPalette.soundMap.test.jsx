/* @vitest-environment jsdom */
// Sounds is hidden from navigation (SHOW_SOUNDS_SECTION = false). The palette
// keeps one discreet way in: a search-only "Sound map" action that is absent
// from the empty-query list but appears when the learner types for it.
import './__testReactGlobal.js';
import React, { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';

vi.mock('./audio.js', () => ({ speak: vi.fn() }));

import CommandPalette from './CommandPalette.jsx';
import { SHOW_SOUNDS_SECTION } from './sectionFlags.js';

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

function render(props = {}) {
  act(() => {
    root.render(<CommandPalette open onClose={() => {}} onAction={() => {}} onPickWord={() => {}} {...props} />);
  });
}

function typeQuery(value) {
  const input = container.querySelector('input');
  act(() => {
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    setter.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

const rowTexts = () => [...container.querySelectorAll('[data-i]')].map((r) => r.textContent);

describe('CommandPalette — hidden Sounds section', () => {
  it('flag defaults to hidden', () => {
    expect(SHOW_SOUNDS_SECTION).toBe(false);
  });

  it('leaves Sounds / Sound map out of the default list but keeps Tone gym', () => {
    render();
    const texts = rowTexts().join(' | ');
    expect(texts).not.toMatch(/Sound map/);
    expect(texts).not.toMatch(/Open Sounds/);
    expect(texts).toMatch(/Tone gym/);
    expect(texts).toMatch(/Open Characters/);
  });

  it('shows a "Sound map" entry when searching "sound" and fires the sounds action', () => {
    const onAction = vi.fn();
    render({ onAction });
    typeQuery('sound');
    const row = [...container.querySelectorAll('[data-i]')].find((r) => /Sound map/.test(r.textContent));
    expect(row).toBeTruthy();
    act(() => { row.click(); });
    expect(onAction).toHaveBeenCalledWith('sounds');
  });
});
