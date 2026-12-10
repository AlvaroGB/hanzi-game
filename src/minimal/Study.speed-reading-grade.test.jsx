/* @vitest-environment jsdom */
// Speed reading: grade buttons are clickable while the check sentence is still
// playing, and a second tap on the same card does not grade again.
import './__testReactGlobal.js';
import React, { act } from 'react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';
import { preloadSentenceVocab } from '../utils/sentenceVocab.js';
import { CURTAIN_FADE_MS } from './DrillIntroCurtain.jsx';
import { CARD_REVEAL_EXPAND_MS } from './cardTiming.js';

const speakSentence = vi.fn(() => new Promise(() => {}));
const stopSpeaking = vi.fn();
const rateWord = vi.fn();

vi.mock('./audio.js', () => ({
  speak: vi.fn(),
  speakSentence: (...args) => speakSentence(...args),
  stopSpeaking: (...args) => stopSpeaking(...args),
  whenSentenceIdle: (fn) => { fn(); return () => {}; },
  prefetchSentence: vi.fn(),
  cancelSentencePrefetch: vi.fn(),
  SLOW_RATE: 0.6,
}));
vi.mock('./data.js', async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, markSeen: vi.fn(), rateWord: (...args) => rateWord(...args) };
});

import Study, { speedReadingSample } from './Study.jsx';
import { ALL_VOCAB } from '../constants/vocabData.js';

const DELAY = CARD_REVEAL_EXPAND_MS + 60;

beforeAll(async () => {
  await preloadSentenceVocab();
});

function press(key) {
  act(() => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  });
}

describe('Speed reading grades during sentence audio', () => {
  let root;
  let host;

  afterEach(() => {
    vi.useRealTimers();
    act(() => root?.unmount());
    host?.remove();
    root = null;
    host = null;
    speakSentence.mockClear();
    stopSpeaking.mockClear();
    rateWord.mockClear();
  });

  it('enables the grade buttons while audio is playing and ignores a second tap', () => {
    const word = ALL_VOCAB.find((w) => w.hsk === 1 && speedReadingSample(w)?.zh);
    expect(word).toBeTruthy();
    const now = Date.now();
    const snapshot = {
      hsk: [1],
      srsMap: {
        [word.id]: {
          introduced: true,
          lastSeen: now,
          reading: { repetitions: 2, interval: 1, easeFactor: 2.5, nextReview: now - 1000 },
        },
      },
    };

    vi.useFakeTimers();
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    act(() => {
      root.render(
        <Study
          snapshot={snapshot}
          onExit={() => {}}
          isDesktop
          focusDrill="speed-reading"
          wordId={word.id}
        />,
      );
    });

    press(' ');
    act(() => { vi.advanceTimersByTime(CURTAIN_FADE_MS + 30); });

    const done = [...host.querySelectorAll('button')].find((b) => b.textContent === 'Done reading');
    expect(done).toBeTruthy();
    act(() => { done.click(); });

    const gradeButtons = () => [...host.querySelectorAll('button.mn-rate-btn')];
    expect(gradeButtons()).toHaveLength(4);
    for (const button of gradeButtons()) {
      expect(button.disabled).toBe(false);
      expect(button.getAttribute('aria-disabled')).not.toBe('true');
    }
    expect(host.textContent).not.toMatch(/Wait for the sentence/);

    act(() => { vi.advanceTimersByTime(DELAY + 20); });
    expect(speakSentence).toHaveBeenCalled();
    for (const button of gradeButtons()) expect(button.disabled).toBe(false);

    // The label leads; the next-interval caption (comeback.js) sits under it.
    const gotIt = gradeButtons().find((b) => b.textContent.startsWith('Got it'));
    act(() => { gotIt.click(); });
    act(() => { gotIt.click(); });
    expect(rateWord).toHaveBeenCalledTimes(1);
    expect(stopSpeaking).toHaveBeenCalled();
  });
});
