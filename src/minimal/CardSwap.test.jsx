/* @vitest-environment jsdom */
import './__testReactGlobal.js';
import React, { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';
import { CARD_LEAVE_MS, CARD_HOLD_MS, CARD_ENTER_MS } from './cardTiming.js';

const playUiSfx = vi.fn();
vi.mock('./uiSfx.js', () => ({
  playUiSfx: (...args) => playUiSfx(...args),
  playGradeSfx: vi.fn(),
}));

import CardSwap from './CardSwap.jsx';

describe('CardSwap', () => {
  let container;
  let root;
  let displayKey;
  let phaseLog;

  beforeEach(() => {
    vi.useFakeTimers();
    // CardSwap chains two rAFs after hold — map them to macrotasks so fake timers flush.
    vi.stubGlobal('requestAnimationFrame', (cb) => setTimeout(() => cb(0), 16));
    vi.stubGlobal('cancelAnimationFrame', (id) => clearTimeout(id));
    playUiSfx.mockClear();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    displayKey = 0;
    phaseLog = [];
    vi.stubGlobal('matchMedia', () => ({
      matches: false,
      addListener() {},
      removeListener() {},
      addEventListener() {},
      removeEventListener() {},
      dispatchEvent() { return false; },
    }));
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  function renderAt(swapKey, display = displayKey) {
    act(() => {
      root.render(
        <CardSwap
          swapKey={swapKey}
          displayKey={display}
          onCommitDisplay={(k) => { displayKey = k; }}
          onPhaseChange={(p) => { phaseLog.push(p); }}
        >
          <div>card-{display}</div>
        </CardSwap>,
      );
    });
  }

  it('runs leave → hold → enter and plays whoosh SFX', () => {
    renderAt(0, 0);
    expect(container.querySelector('[data-card-phase="idle"]')).toBeTruthy();

    renderAt(1, 0);
    expect(container.querySelector('[data-card-phase="leave"]')).toBeTruthy();
    expect(container.querySelector('.mn-card-leave')).toBeTruthy();
    expect(playUiSfx).toHaveBeenCalledWith('card_leave');

    act(() => { vi.advanceTimersByTime(CARD_LEAVE_MS); });
    expect(phaseLog).toContain('hold');
    act(() => { vi.advanceTimersByTime(CARD_HOLD_MS); });
    expect(displayKey).toBe(1);
    act(() => { vi.advanceTimersByTime(16); });
    act(() => { vi.advanceTimersByTime(16); });

    expect(playUiSfx.mock.calls.map((c) => c[0])).toEqual(['card_leave', 'card_enter']);
    expect(phaseLog).toContain('enter');

    act(() => { vi.advanceTimersByTime(CARD_ENTER_MS); });
    expect(phaseLog[phaseLog.length - 1]).toBe('idle');
  });

  it('skips animation under reduced motion', () => {
    vi.stubGlobal('matchMedia', (q) => ({
      matches: String(q).includes('prefers-reduced-motion'),
      addListener() {},
      removeListener() {},
      addEventListener() {},
      removeEventListener() {},
      dispatchEvent() { return false; },
    }));
    renderAt(0, 0);
    renderAt(1, 0);
    expect(displayKey).toBe(1);
    expect(playUiSfx).not.toHaveBeenCalled();
    expect(container.querySelector('[data-card-phase="idle"]')).toBeTruthy();
  });
});
