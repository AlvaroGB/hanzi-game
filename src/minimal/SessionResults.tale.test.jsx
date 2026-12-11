/* @vitest-environment jsdom */
import './__testReactGlobal.js';
import React, { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';

vi.mock('./TierEmblem.jsx', () => ({
  default: ({ id }) => <div data-testid="emblem">{id}</div>,
}));
vi.mock('../utils/streak.js', () => ({
  getDailyWordProgress: () => ({ count: 8 }),
}));
vi.mock('./data.js', async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, getDailyGoal: () => 20 };
});

import SessionResults from './SessionResults.jsx';
import { ResultsTaleContext, pickResultsTale } from './taleResultsNotice.js';
import { collectNewlyUnlocked, getUnseenUnlocked } from '../utils/tales.js';
import { segmentSentence } from '../utils/segmentSentence.js';
import STORIES from '../stories.json';

const FIRST = STORIES.find((s) => s.id === 'micro-thanks') || STORIES[0];

// An srsMap in which every word of the first micro-tale has been studied, so it
// is eligible for release (≥ UNLOCK_THRESHOLD of its unique words).
function srsMapFor(story) {
  const map = {};
  for (const line of story.sentences) {
    for (const tok of segmentSentence(line.zh)) {
      if (tok.type === 'word') for (const id of tok.vocabIds) map[id] = { lastSeen: Date.now() };
    }
  }
  return map;
}

let container;
let root;
beforeEach(() => {
  try { localStorage.clear(); } catch { /* */ }
  vi.stubGlobal('matchMedia', () => ({
    matches: true, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {},
  }));
});
afterEach(() => {
  if (root) act(() => root.unmount());
  if (container) { container.remove(); container = null; }
  root = null;
});

function render(api, props = {}) {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  const results = (
    <SessionResults
      stats={{ recall: 1, reading: 0, listening: 0, phonetics: 0, writing: 0, production: 0, correct: 1, introduced: 8 }}
      onExit={() => {}}
      onAgain={() => {}}
      itemsStudied={8}
      {...props}
    />
  );
  act(() => {
    root.render(api ? <ResultsTaleContext.Provider value={api}>{results}</ResultsTaleContext.Provider> : results);
  });
  return container;
}

describe('Results: new story unlocked', () => {
  it('runs the shell release pass, names the released tale, and opens it', () => {
    const srsMap = srsMapFor(FIRST);
    const openTale = vi.fn();
    const releaseTales = vi.fn(() => collectNewlyUnlocked(srsMap));
    const onExit = vi.fn();
    const c = render({ releaseTales, openTale }, { onExit });

    expect(releaseTales).toHaveBeenCalledTimes(1);
    expect(getUnseenUnlocked()).toContain(FIRST.id);
    const row = c.querySelector('[data-testid="results-new-tale"]');
    expect(row).toBeTruthy();
    expect(row.textContent).toContain('New story unlocked');
    expect(row.textContent).toContain(FIRST.title);
    expect(row.textContent).toContain('Read it');

    // The primary CTA stays the main action; the row is not an .mn-cta.
    expect(row.classList.contains('mn-cta')).toBe(false);
    expect(c.querySelectorAll('.mn-cta').length).toBe(1);

    act(() => row.click());
    expect(onExit).toHaveBeenCalledTimes(1);
    expect(openTale).toHaveBeenCalledWith(FIRST.id);
  });

  it('announces an older unseen tale once, then stays quiet', () => {
    const srsMap = srsMapFor(FIRST);
    collectNewlyUnlocked(srsMap); // released earlier (e.g. on Today), badge still lit
    const api = { releaseTales: () => [], openTale: vi.fn() };
    const first = render(api);
    expect(first.querySelector('[data-testid="results-new-tale"]')).toBeTruthy();
    act(() => root.unmount()); root = null; container.remove(); container = null;

    const second = render(api);
    expect(second.querySelector('[data-testid="results-new-tale"]')).toBeNull();
  });

  it('shows nothing when no tale was released or is pending', () => {
    const c = render({ releaseTales: () => [], openTale: vi.fn() });
    expect(c.querySelector('[data-testid="results-new-tale"]')).toBeNull();
  });

  it('shows nothing without the shell (no way to open a tale)', () => {
    collectNewlyUnlocked(srsMapFor(FIRST));
    const c = render(null);
    expect(c.querySelector('[data-testid="results-new-tale"]')).toBeNull();
  });

  it('prefers the tale this sitting released, and skips ones the learner cannot open', () => {
    const other = STORIES.find((s) => s.id !== FIRST.id);
    expect(pickResultsTale([FIRST, other]).id).toBe(FIRST.id);
    expect(pickResultsTale([FIRST], { canOpen: () => false })).toBeNull();
  });
});
