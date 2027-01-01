/* @vitest-environment jsdom */
// Tales list/cards view: compact list is the default, the toggle switches to big
// cards, and the choice is remembered. Translation follows the learner's language only.
import './__testReactGlobal.js';
import React, { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';

vi.mock('../firebase', () => ({ logEvent: vi.fn() }));
vi.mock('./audio.js', () => ({ speakTale: vi.fn(), playConversation: vi.fn(), stopConversation: vi.fn(), assignStoryVoices: () => [] }));

import Tales from './Tales.jsx';
import stories from '../stories.json';

let container;
beforeEach(() => {
  localStorage.clear();
  localStorage.setItem('hanzi_tales_unlocked', JSON.stringify(stories.filter((s) => s.hsk === 1).map((s) => s.id)));
  if (!global.ResizeObserver) global.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
});
afterEach(() => { container?.remove(); container = null; localStorage.clear(); });

function mount() {
  container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => { root.render(<Tales isDesktop={false} srsMap={{}} />); });
  return container;
}

describe('Tales view toggle', () => {
  it('defaults to compact rows; the toggle switches to cards and remembers it', () => {
    const c = mount();
    expect(c.querySelectorAll('[data-tale-row]').length).toBeGreaterThan(3);
    expect(c.querySelector('[data-tales-view="list"]').getAttribute('aria-pressed')).toBe('true');
    act(() => c.querySelector('[data-tales-view="cards"]').click());
    expect(c.querySelectorAll('[data-tale-row]').length).toBe(0);
    expect(c.querySelectorAll('[data-tale-index]').length).toBeGreaterThan(3);
    expect(localStorage.getItem('hanzi_tales_view')).toBe('cards');
  });
  it('starts in cards when that was saved', () => {
    localStorage.setItem('hanzi_tales_view', 'cards');
    const c = mount();
    expect(c.querySelectorAll('[data-tale-row]').length).toBe(0);
    expect(c.querySelector('[data-tales-view="cards"]').getAttribute('aria-pressed')).toBe('true');
  });
  it('rows show the English title translation only for English learners', () => {
    const c = mount();
    const first = stories.find((s) => s.hsk === 1);
    expect(c.textContent).toContain(first.titleEn);
    act(() => { container.remove(); });
    localStorage.setItem('hanzi_ui_language', 'spanish');
    const c2 = mount();
    expect(c2.querySelectorAll('[data-tale-row]').length).toBeGreaterThan(0);
    expect(c2.querySelector('.mn-tale-row-gloss')).toBeNull(); // no Spanish title exists → nothing, not English
  });
});
