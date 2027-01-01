/* @vitest-environment jsdom */
import './__testReactGlobal.js';
import React, { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';

vi.mock('../firebase', () => ({ logEvent: vi.fn() }));
vi.mock('./audio.js', () => ({
  speakTale: vi.fn(),
  playConversation: vi.fn(),
  stopConversation: vi.fn(),
  assignStoryVoices: () => [],
}));

import Tales from './Tales.jsx';

let container;
beforeEach(() => {
  if (!global.ResizeObserver) {
    global.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
});
afterEach(() => {
  if (container) { container.remove(); container = null; }
});

function mount() {
  container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => { root.render(<Tales isDesktop={false} srsMap={{}} />); });
  return container;
}

describe('Tales empty filters', () => {
  it('level, length and topic chips share the one compact chip class (no per-chip heights)', () => {
    const c = mount();
    const hsk1 = [...c.querySelectorAll('button')].find((b) => b.textContent === 'HSK 1');
    expect(hsk1).toBeTruthy();
    expect(hsk1.classList.contains('mn-tales-chip')).toBe(true);
    expect(hsk1.style.height).toBe(''); // height comes from .mn-tales-chip (32px), see e2e/tales-filters.spec.js
    const long = [...c.querySelectorAll('button')].find((b) => b.textContent === 'Long');
    expect(long.classList.contains('mn-tales-chip')).toBe(true);
    expect(c.querySelector('select.mn-tales-chip')).toBeTruthy();
  });

  it('offers Show all tales instead of a dead-end caption', () => {
    const c = mount();
    const hsk1 = [...c.querySelectorAll('button')].find((b) => b.textContent === 'HSK 1');
    const longBtn = [...c.querySelectorAll('button')].find((b) => b.textContent === 'Long');
    expect(hsk1 && longBtn).toBeTruthy();
    act(() => { hsk1.click(); longBtn.click(); });
    const topic = c.querySelector('select[aria-label]');
    expect(topic).toBeTruthy();
    act(() => {
      topic.value = 'food';
      topic.dispatchEvent(new Event('change', { bubbles: true }));
    });
    const empty = c.querySelector('[data-testid="tales-empty"]');
    expect(empty).toBeTruthy();
    expect(empty.textContent).toMatch(/Nothing in this slice/);
    expect(empty.textContent).not.toMatch(/No tales match these filters/);
    const showAll = c.querySelector('[data-testid="tales-show-all"]');
    expect(showAll).toBeTruthy();
    act(() => { showAll.click(); });
    expect(c.querySelector('[data-testid="tales-empty"]')).toBeNull();
  });
});
