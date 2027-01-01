/* @vitest-environment jsdom */
// Guard (Álvaro, mobile Session Complete): no skill-counter row; the meanings grid
// starts collapsed (count + "needs another look" stay in the header) and expands on
// tap; the colored milestone cards sit under a visible section heading.
import './__testReactGlobal.js';
import React, { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';

vi.mock('./TierEmblem.jsx', () => ({ default: () => <div /> }));
vi.mock('../utils/streak.js', () => ({ getDailyWordProgress: () => ({ count: 40 }) }));
vi.mock('./data.js', async (o) => ({ ...(await o()), getDailyGoal: () => 20 }));

import SessionResults from './SessionResults.jsx';
import { dismissNoAudio } from './audio.js';

vi.mock('./audio.js', async (o) => ({ ...(await o()), dismissNoAudio: vi.fn() }));

let container;
beforeEach(() => {
  try { localStorage.clear(); } catch { /* */ }
  vi.stubGlobal('matchMedia', () => ({ matches: true, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }));
});
afterEach(() => { container?.remove(); container = null; });

function render() {
  container = document.createElement('div');
  document.body.appendChild(container);
  const met = [{ hanzi: '好', missed: true }, { hanzi: '你', introduced: true }, { hanzi: '是' }];
  act(() => {
    createRoot(container).render(
      <SessionResults stats={{ recall: 5, listening: 3, production: 3, phonetics: 1, writing: 5, correct: 11, met }}
        onExit={() => {}} onAgain={() => {}} itemsStudied={50} />,
    );
  });
  return container;
}

describe('Session Complete is decluttered', () => {
  it('dismisses a leftover no-audio banner so it cannot cover the results actions', () => {
    render();
    expect(dismissNoAudio).toHaveBeenCalled();
  });

  it('has no skill-counter row', () => {
    const c = render();
    expect(c.querySelector('[aria-label="Skills fed"]')).toBeNull();
    expect(c.querySelector('.mn-results-skillline')).toBeNull();
    expect(c.textContent).not.toMatch(/Listening\s*3|Production\s*3|Writing\s*5/);
  });

  it('word grid starts collapsed, header keeps count + miss marker, expands on tap', () => {
    const c = render();
    const toggle = c.querySelector('[data-testid="results-words-toggle"]');
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(toggle.textContent).toMatch(/3 meanings this session/);
    expect(toggle.textContent).toMatch(/needs another look/);
    expect(c.querySelector('.mn-results-word-grid')).toBeNull();
    act(() => toggle.click());
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(c.querySelectorAll('.mn-results-word')).toHaveLength(3);
    act(() => toggle.click());
    expect(c.querySelector('.mn-results-word-grid')).toBeNull();
  });

  it('milestone cards have a section heading', () => {
    const c = render();
    const h = c.querySelector('[data-testid="results-next-title"]');
    expect(h?.tagName).toBe('H2');
    expect(h.textContent.trim().length).toBeGreaterThan(0);
    expect(c.querySelector('.mn-results-next').contains(h)).toBe(true);
    expect(c.querySelector('.mn-results-next').getAttribute('aria-labelledby')).toBe(h.id);
  });
});
