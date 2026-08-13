/* @vitest-environment jsdom */
import './__testReactGlobal.js';
import React, { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';

vi.mock('./drillCards.jsx', () => ({ hapticTap: vi.fn() }));
vi.mock('./uiSfx.js', () => ({ playUiSfx: vi.fn(), playGradeSfx: vi.fn() }));

import DrillIntroCurtain, {
  sessionWantsDrillIntro,
  sessionAllowsEndlessMode,
  markSmartMixCurtainShown,
  CURTAIN_FADE_MS,
} from './DrillIntroCurtain.jsx';

describe('sessionWantsDrillIntro', () => {
  beforeEach(() => {
    try { localStorage.clear(); } catch { /* */ }
  });
  it('is true for focused / named sittings', () => {
    expect(sessionWantsDrillIntro({ focusDrill: 'look-alikes' })).toBe(true);
    expect(sessionWantsDrillIntro({ focusSkill: 'reading' })).toBe(true);
    expect(sessionWantsDrillIntro({ weakOnly: true })).toBe(true);
    expect(sessionWantsDrillIntro({ refreshOnly: true })).toBe(true);
    expect(sessionWantsDrillIntro({ wordId: 'x' })).toBe(true);
    expect(sessionWantsDrillIntro({ reviewLearning: true })).toBe(true);
  });
  it('is once per day for Smart Mix', () => {
    expect(sessionWantsDrillIntro({})).toBe(true);
    markSmartMixCurtainShown();
    expect(sessionWantsDrillIntro({})).toBe(false);
    expect(sessionWantsDrillIntro({ focusDrill: 'listening' })).toBe(true);
  });
});

describe('sessionAllowsEndlessMode', () => {
  it('is true for open-bank drills', () => {
    expect(sessionAllowsEndlessMode({ focusDrill: 'look-alikes' })).toBe(true);
    expect(sessionAllowsEndlessMode({ focusDrill: 'recall' })).toBe(true);
    expect(sessionAllowsEndlessMode({})).toBe(true);
  });
  it('is false for closed discovery / single-word sittings', () => {
    expect(sessionAllowsEndlessMode({ focusDrill: 'char-discover' })).toBe(false);
    expect(sessionAllowsEndlessMode({ wordId: 'hsk1-foo' })).toBe(false);
  });
});

describe('DrillIntroCurtain', () => {
  let container;
  let root;
  beforeEach(() => {
    vi.useFakeTimers();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });
  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.useRealTimers();
  });

  it('shows title + blurb and fires onDone after Space + fade', () => {
    const onDone = vi.fn();
    act(() => {
      root.render(
        <DrillIntroCurtain
          title="Look-alikes"
          sub="Tell confusable characters apart"
          tag="Drill"
          glyph="辨"
          tint="var(--mn-skill-reading)"
          dismiss="confirm"
          isDesktop
          onDone={onDone}
        />,
      );
    });
    expect(container.textContent).toMatch(/Look-alikes/);
    expect(container.textContent).toMatch(/Tell confusable/);
    expect(onDone).not.toHaveBeenCalled();

    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
    });
    expect(onDone).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(CURTAIN_FADE_MS + 20);
    });
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('shows a discreet Endless Mode toggle when allowed, without dismissing', () => {
    const onDone = vi.fn();
    const onEndlessChange = vi.fn();
    act(() => {
      root.render(
        <DrillIntroCurtain
          title="Look-alikes"
          sub="Tell confusable characters apart"
          tag="Drill"
          glyph="辨"
          dismiss="confirm"
          isDesktop
          allowEndless
          endless={false}
          onEndlessChange={onEndlessChange}
          onDone={onDone}
        />,
      );
    });
    expect(container.textContent).toMatch(/Enable Endless Mode/);
    const btn = container.querySelector('.mn-discover-endless');
    expect(btn).toBeTruthy();
    act(() => { btn.click(); });
    expect(onEndlessChange).toHaveBeenCalledWith(true);
    expect(onDone).not.toHaveBeenCalled();
  });

  it('hides Endless Mode when not allowed', () => {
    act(() => {
      root.render(
        <DrillIntroCurtain
          title="Next characters"
          sub="Meet new high-frequency characters"
          tag="Drill"
          glyph="新"
          dismiss="confirm"
          isDesktop
          allowEndless={false}
          onDone={() => {}}
        />,
      );
    });
    expect(container.textContent).not.toMatch(/Endless Mode/);
  });
});
