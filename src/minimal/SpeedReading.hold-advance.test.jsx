/* @vitest-environment jsdom */
// Speed reading still plays the check sentence after reveal, and that playback
// does not lock the card. Grade buttons live on the Study runner; this pins
// the card side (audio still starts, no busy callback, sentence stays tappable).
import './__testReactGlobal.js';
import React, { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';
import { CARD_REVEAL_EXPAND_MS } from './cardTiming.js';

const speakSentence = vi.fn();
vi.mock('./audio.js', async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, speakSentence: (...args) => speakSentence(...args), speak: vi.fn(), stopSpeaking: vi.fn() };
});

import { SpeedReadingCard, speedReadingSample } from './Study.jsx';
import { ALL_VOCAB } from '../constants/vocabData.js';

const DELAY = CARD_REVEAL_EXPAND_MS + 60;

let container;
afterEach(() => {
  if (container) { container.remove(); container = null; }
  vi.useRealTimers();
});

beforeEach(() => {
  speakSentence.mockReset();
});

describe('SpeedReadingCard plays the sentence without locking the card', () => {
  it('starts sentence audio after reveal while the sentence stays tappable', async () => {
    const word = ALL_VOCAB.find((w) => speedReadingSample(w)?.zh);
    expect(word).toBeTruthy();

    let resolvePlay;
    speakSentence.mockImplementation(() => new Promise((res) => { resolvePlay = res; }));

    container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    vi.useFakeTimers();
    act(() => {
      root.render(
        <SpeedReadingCard
          word={word}
          revealed
          studiedIds={null}
          onReveal={() => {}}
        />,
      );
    });

    expect(container.textContent).not.toMatch(/Wait for the sentence/);
    expect(speakSentence).not.toHaveBeenCalled();

    await act(async () => {
      vi.advanceTimersByTime(DELAY);
      await Promise.resolve();
    });
    expect(speakSentence).toHaveBeenCalled();
    const replay = container.querySelector('button[aria-label="Play sentence"]');
    expect(replay).toBeTruthy();
    expect(replay.disabled).toBe(false);
    expect(container.textContent).not.toMatch(/Wait for the sentence/);

    await act(async () => { resolvePlay(); await Promise.resolve(); });
    act(() => root.unmount());
  });
});
