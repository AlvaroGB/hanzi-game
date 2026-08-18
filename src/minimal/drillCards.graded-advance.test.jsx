/* @vitest-environment jsdom */
// Shared MC grading helpers in drillCards.jsx — the contract every self-graded
// option card depends on. Card-specific coverage lives elsewhere (e.g. LookAlike).
import './__testReactGlobal.js';
import React, { act, useEffect } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';

vi.mock('./audio.js', () => ({
  speak: vi.fn(),
  speakSentence: vi.fn(),
  speakPhoneticsFoil: vi.fn(),
  hasPhoneticsFoil: () => false,
}));

const {
  optFeedbackClass,
  useGradedAdvance,
  hapticTap,
} = await import('./drillCards.jsx');
const { buildCollocationOptions } = await import('./collocationOptions.js');

describe('optFeedbackClass', () => {
  it('maps correct / wrong / idle to shared mn-opt classes', () => {
    expect(optFeedbackClass(true, false)).toBe('mn-opt mn-opt-correct');
    expect(optFeedbackClass(false, true)).toBe('mn-opt mn-opt-wrong');
    expect(optFeedbackClass(false, false)).toBe('mn-opt');
  });
});

describe('hapticTap', () => {
  it('fires a short vibrate when supported', () => {
    const vibrate = vi.fn();
    vi.stubGlobal('navigator', { vibrate });
    hapticTap();
    expect(vibrate).toHaveBeenCalledWith(12);
    vi.unstubAllGlobals();
  });

  it('no-ops when vibrate is missing', () => {
    vi.stubGlobal('navigator', {});
    expect(() => hapticTap()).not.toThrow();
    vi.unstubAllGlobals();
  });
});

describe('buildCollocationOptions', () => {
  it('uses session option pinyin instead of relying on global Hanzi lookup', () => {
    const pair = {
      correctHanzi: '以为',
      foilHanzi: '测试词',
    };
    const word = {
      id: '以为',
      hanzi: '以为',
      pinyin: 'yǐwéi',
      _options: [
        { hanzi: '测试词', pinyin: 'cèshìcí' },
        { hanzi: '以为', pinyin: 'yǐwéi' },
      ],
    };

    expect(buildCollocationOptions(word, pair)).toEqual([
      { hanzi: '测试词', py: 'cèshìcí', correct: false },
      { hanzi: '以为', py: 'yǐwéi', correct: true },
    ]);
  });
});

function Harness({ onDone, apiRef }) {
  const api = useGradedAdvance(onDone);
  useEffect(() => { apiRef.current = api; }, [api, apiRef]);
  return (
    <div>
      <span data-testid="picked">{api.picked == null ? 'none' : String(api.picked)}</span>
      <button type="button" data-testid="pick-wrong" onClick={() => api.choose(0, false)}>wrong</button>
      <button type="button" data-testid="pick-right" onClick={() => api.choose(1, true)}>right</button>
      <button type="button" data-testid="advance" onClick={api.advance}>continue</button>
    </div>
  );
}

describe('useGradedAdvance', () => {
  let container;
  let root;
  let apiRef;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    apiRef = { current: null };
  });
  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  const mount = (onDone) => act(() => {
    root.render(<Harness onDone={onDone} apiRef={apiRef} />);
  });

  it('locks the first choose and ignores a second pick', () => {
    const onDone = vi.fn();
    mount(onDone);
    act(() => container.querySelector('[data-testid="pick-wrong"]').click());
    expect(container.querySelector('[data-testid="picked"]').textContent).toBe('0');
    act(() => container.querySelector('[data-testid="pick-right"]').click());
    expect(container.querySelector('[data-testid="picked"]').textContent).toBe('0');
    expect(onDone).not.toHaveBeenCalled();
  });

  it('advance reports the locked correctness', () => {
    const onDone = vi.fn();
    mount(onDone);
    act(() => container.querySelector('[data-testid="pick-right"]').click());
    act(() => container.querySelector('[data-testid="advance"]').click());
    expect(onDone).toHaveBeenCalledWith(true);
  });

  it('Enter advances after a pick', () => {
    const onDone = vi.fn();
    mount(onDone);
    act(() => container.querySelector('[data-testid="pick-wrong"]').click());
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    });
    expect(onDone).toHaveBeenCalledWith(false);
  });
});
