/* @vitest-environment jsdom */
// Regression guard for the ASR auto-grade double-grade race.
//
// The production (speaking) card auto-grades "good" 800 ms after a matching mic
// transcript. That grade must fire AT MOST ONCE per card. The bug: the pending
// 800 ms timer was never cancelled, so if the learner tapped Show answer (reveal)
// and self-rated inside the window, both the manual grade AND the stale auto-grade
// ran — SM-2 advanced two reps and the parent's setIdx skipped a card.
//
// The fix cancels the pending auto-grade the moment `revealed` flips true (reveal
// always precedes any manual grade), and on unmount. These tests drive a mocked
// SpeechRecognition and assert onAutoGrade fires exactly once — or not at all when
// the card is revealed first.
import './__testReactGlobal.js';
import React, { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';

vi.mock('./audio.js', () => ({ speak: vi.fn() }));

// SR_CLASS / SR_SUPPORTED in ProductionCard are captured at module-import time.
// ES imports are hoisted above top-level statements, so the mock must be installed
// in a vi.hoisted block (which runs before the imports) to be visible to the module.
// A minimal SpeechRecognition stand-in: the component wires `onresult`/`onend` onto
// the instance; `getLiveRec()` hands the test the live instance to drive them.
const { getLiveRec } = vi.hoisted(() => {
  let liveRec = null;
  class FakeRecognition {
    constructor() {
      this.lang = '';
      this.onresult = null;
      this.onerror = null;
      this.onend = null;
      liveRec = this;
    }
    start() {}
    stop() {}
  }
  globalThis.window = globalThis.window || {};
  window.SpeechRecognition = FakeRecognition;
  return { getLiveRec: () => liveRec };
});

// Simulate a recognition result with a single transcript alternative.
function fireResult(transcript) {
  act(() => {
    getLiveRec().onresult({ results: [[{ transcript }]] });
  });
}

import ProductionCard from './ProductionCard.jsx';

const WORD = { id: 'w1', hanzi: '你好', pinyin: 'nǐ hǎo', english: 'hello', hsk: 1 };

let container;
let root;

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  act(() => { root?.unmount(); });
  if (container) { container.remove(); container = null; }
  root = null;
  vi.useRealTimers();
});

function render(props) {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => { root.render(<ProductionCard word={WORD} revealed={false} {...props} />); });
}

// Start listening: click the mic button so the component constructs a recognizer.
function tapMic() {
  const mic = container.querySelector('button[aria-label]');
  act(() => { mic.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
}

describe('ProductionCard ASR auto-grade', () => {
  it('auto-grades good exactly once on a matching transcript', () => {
    const onAutoGrade = vi.fn();
    render({ onAutoGrade });
    tapMic();
    fireResult('你好');

    // Timer is pending — nothing yet.
    expect(onAutoGrade).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(800); });
    expect(onAutoGrade).toHaveBeenCalledTimes(1);
    expect(onAutoGrade).toHaveBeenCalledWith('good');

    // No further fires even well past the window.
    act(() => { vi.advanceTimersByTime(2000); });
    expect(onAutoGrade).toHaveBeenCalledTimes(1);
  });

  it('does NOT auto-grade if the card is revealed inside the 800ms window', () => {
    // This is the double-grade race: reveal (which always precedes a manual grade)
    // must cancel the pending auto-grade so the manual grade is the only one.
    const onAutoGrade = vi.fn();
    render({ onAutoGrade });
    tapMic();
    fireResult('你好');

    // Learner taps Show answer 300ms in → parent re-renders with revealed=true.
    act(() => { vi.advanceTimersByTime(300); });
    act(() => { root.render(<ProductionCard word={WORD} revealed={true} onAutoGrade={onAutoGrade} />); });

    // Run past the original deadline — the auto-grade must never fire.
    act(() => { vi.advanceTimersByTime(2000); });
    expect(onAutoGrade).not.toHaveBeenCalled();
  });

  it('does NOT fire a pending auto-grade after unmount (advancing to the next card)', () => {
    const onAutoGrade = vi.fn();
    render({ onAutoGrade });
    tapMic();
    fireResult('你好');

    // Card advances before the 800ms elapses → this instance unmounts.
    act(() => { vi.advanceTimersByTime(300); });
    act(() => { root.unmount(); root = null; });

    act(() => { vi.advanceTimersByTime(2000); });
    expect(onAutoGrade).not.toHaveBeenCalled();
  });
});
