/* @vitest-environment jsdom */
import './__testReactGlobal.js';
import React, { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';
import { CARD_REVEAL_EXPAND_MS } from './cardTiming.js';

const speakSentence = vi.fn();
vi.mock('./audio.js', async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, speakSentence: (...args) => speakSentence(...args), speak: vi.fn() };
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

describe('SpeedReadingCard holds advance while the sentence plays', () => {
  it('reports busy from reveal until speakSentence settles, then releases', async () => {
    const word = ALL_VOCAB.find((w) => speedReadingSample(w)?.zh);
    expect(word).toBeTruthy();

    let resolvePlay;
    speakSentence.mockImplementation(() => new Promise((res) => { resolvePlay = res; }));

    const busy = [];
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
          onAudioBusy={(v) => busy.push(v)}
        />,
      );
    });

    expect(busy[busy.length - 1]).toBe(true);
    expect(speakSentence).not.toHaveBeenCalled();

    await act(async () => {
      vi.advanceTimersByTime(DELAY);
      await Promise.resolve();
    });
    expect(speakSentence).toHaveBeenCalled();
    expect(busy[busy.length - 1]).toBe(true);

    await act(async () => { resolvePlay(); await Promise.resolve(); });
    expect(busy[busy.length - 1]).toBe(false);

    act(() => root.unmount());
  });
});
