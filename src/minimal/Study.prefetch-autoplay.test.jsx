/* @vitest-environment jsdom */
// Next-card sentence prefetch stays one clip ahead, and leaving Study aborts it.
// Must precede the Study import: installs the `React` global the classic-runtime
// JSX transform expects. Import order matters.
import './__testReactGlobal.js';
import React, { act } from 'react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';
import { preloadSentenceVocab } from '../utils/sentenceVocab.js';
import { CURTAIN_FADE_MS } from './DrillIntroCurtain.jsx';

vi.mock('./audio.js', () => ({
  speak: vi.fn(),
  speakSentence: vi.fn(),
  whenSentenceIdle: (fn) => { fn(); return () => {}; },
  prefetchSentence: vi.fn(),
  cancelSentencePrefetch: vi.fn(),
}));
vi.mock('./data.js', async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, markSeen: vi.fn(), rateWord: vi.fn() };
});

import Study from './Study.jsx';
import { prefetchSentence, cancelSentencePrefetch } from './audio.js';
import vocabAll from '../hsk-vocabulary.json';

const vocab = vocabAll.filter((v) => v.hsk >= 1 && v.hsk <= 3);

beforeAll(async () => {
  await preloadSentenceVocab();
});

function makeSnapshot() {
  const now = Date.now();
  const srsMap = {};
  for (const w of vocab.filter((v) => v.hsk === 1)) {
    srsMap[w.id] = {
      introduced: true,
      lastSeen: now,
      recall: { repetitions: 2, interval: 1, easeFactor: 2.5, nextReview: now - 1000 },
    };
  }
  return { hsk: [1], srsMap };
}

function textsPrefetched() {
  return prefetchSentence.mock.calls.map((call) => call[0]);
}

function press(key) {
  act(() => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  });
}

describe('Study sentence prefetch', () => {
  let root;
  let host;

  afterEach(() => {
    vi.useRealTimers();
    act(() => root?.unmount());
    host?.remove();
    root = null;
    host = null;
    vi.clearAllMocks();
  });

  it('prefetches at most one sentence per card advance and cancels on unmount', () => {
    vi.useFakeTimers();
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);

    act(() => {
      root.render(
        <Study snapshot={makeSnapshot()} onExit={() => {}} isDesktop wordId="我" />
      );
    });

    const opening = textsPrefetched();
    expect(opening).toHaveLength(1);
    expect(opening[0]).toEqual(expect.any(String));
    expect(prefetchSentence.mock.calls[0]).toHaveLength(1);

    // Past the intro curtain, reveal, then grade — one advance, one more text.
    press(' ');
    act(() => { vi.advanceTimersByTime(CURTAIN_FADE_MS + 20); });
    press(' ');
    press('3');

    const added = textsPrefetched().slice(opening.length);
    expect(added).toHaveLength(1);
    expect(added[0]).toEqual(expect.any(String));
    expect(prefetchSentence.mock.calls[opening.length]).toHaveLength(1);
    expect(cancelSentencePrefetch).not.toHaveBeenCalled();

    vi.useRealTimers();
    act(() => root.unmount());
    root = null;
    expect(cancelSentencePrefetch).toHaveBeenCalled();
  });
});
