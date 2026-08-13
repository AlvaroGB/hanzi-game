/* @vitest-environment jsdom */
// Regression guard for Bug 8: Sentence Bloom TTS / setState after exit.
//
// generateArc() fires a fetch to /api/expand, then on the response calls
// setSteps/setRevealed/... and speakSentence(arc[0].hanzi). If the learner leaves Bloom
// (component unmounts) while that request is in flight, the resolved response
// must NOT: (a) call sentence TTS — which would play audio over Home/another
// tab, or (b) call setState — which warns and is wasted work. On unmount the component
// also calls stopSpeaking() (like TeaHouse) to cut any audio that just started.
import './__testReactGlobal.js';
import React, { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';

// Audio: assert sentence TTS is never called post-unmount, and stopSpeaking fires on unmount.
const speak = vi.fn();
const speakSentence = vi.fn();
const stopSpeaking = vi.fn();
vi.mock('./audio.js', () => ({
  speak: (...a) => speak(...a),
  speakSentence: (...a) => speakSentence(...a),
  stopSpeaking: (...a) => stopSpeaking(...a),
}));

// Keep the persistence + credit side effects inert (they read/write localStorage
// and the save file — irrelevant to the unmount race and noisy in a jsdom test).
vi.mock('../utils/saveLoad.js', () => ({ loadGame: () => ({ srsMap: {} }) }));
vi.mock('../utils/blooms.js', () => ({ saveBloom: vi.fn(), loadBlooms: () => ({}) }));
vi.mock('./data.js', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    creditBloomPractice: vi.fn(),
    creditBloomExposure: vi.fn(() => []),
    isStudied: () => false,
  };
});
vi.mock('../firebase', () => ({ authHeaders: async () => ({ 'Content-Type': 'application/json' }) }));

import SentenceBloom from './SentenceBloom.jsx';

const SEED = { id: '茶', hanzi: '茶', pinyin: 'chá', english: 'tea' };

let container, root, resolveFetch;

beforeEach(() => {
  speak.mockClear();
  speakSentence.mockClear();
  stopSpeaking.mockClear();
  // fetch resolves only when we call resolveFetch() — lets us unmount mid-flight.
  global.fetch = vi.fn(() => new Promise((res) => { resolveFetch = () => res({
    ok: true,
    json: async () => ({ steps: [{ hanzi: '我喝茶。', pinyin: 'Wǒ hē chá.', english: 'I drink tea.', added: '我喝茶。', newWords: [] }] }),
  }); }));
});

afterEach(() => {
  act(() => { root?.unmount(); });
  if (container) { container.remove(); container = null; }
  root = null;
  vi.restoreAllMocks();
});

async function render() {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  // The deep-link effect calls generateArc, which awaits authHeaders() before
  // fetch — so flush microtasks inside act to let the fetch actually kick off.
  await act(async () => {
    root.render(<SentenceBloom snapshot={{ srsMap: {} }} onExit={() => {}} initialSeed={SEED} user={{ uid: 'test' }} onUpgrade={() => {}} />);
    await Promise.resolve();
  });
}

describe('SentenceBloom async cleanup (Bug 8)', () => {
  it('does NOT speak or setState after the component unmounts mid-generation', async () => {
    await render();
    // Deep-link seed auto-starts generateArc → fetch is in flight, unresolved.
    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect(speakSentence).not.toHaveBeenCalled();

    // Learner leaves Bloom before the arc comes back.
    act(() => { root.unmount(); root = null; });
    // stopSpeaking must fire on unmount to cut any audio that just started.
    expect(stopSpeaking).toHaveBeenCalled();

    // Now the request resolves — the guard must swallow it: no TTS, no warning.
    const warn = vi.spyOn(console, 'error').mockImplementation(() => {});
    await act(async () => { resolveFetch(); await Promise.resolve(); });
    expect(speakSentence).not.toHaveBeenCalled();
    // No "setState on unmounted component" / act warnings leaked through.
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it('DOES speak the seed sentence when still mounted when the arc arrives', async () => {
    await render();
    await act(async () => { resolveFetch(); await Promise.resolve(); });
    expect(speakSentence).toHaveBeenCalledWith('我喝茶。');
  });
});
