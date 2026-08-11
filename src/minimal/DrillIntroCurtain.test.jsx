/* @vitest-environment jsdom */
import './__testReactGlobal.js';
import React, { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';

vi.mock('./drillCards.jsx', () => ({ hapticTap: vi.fn() }));
vi.mock('./uiSfx.js', () => ({ playUiSfx: vi.fn(), playGradeSfx: vi.fn() }));

import DrillIntroCurtain, {
  sessionWantsDrillIntro,
  CURTAIN_FADE_MS,
} from './DrillIntroCurtain.jsx';

describe('sessionWantsDrillIntro', () => {
  it('is true for focused / named sittings', () => {
    expect(sessionWantsDrillIntro({ focusDrill: 'look-alikes' })).toBe(true);
    expect(sessionWantsDrillIntro({ focusSkill: 'reading' })).toBe(true);
    expect(sessionWantsDrillIntro({ weakOnly: true })).toBe(true);
    expect(sessionWantsDrillIntro({ refreshOnly: true })).toBe(true);
    expect(sessionWantsDrillIntro({ wordId: 'x' })).toBe(true);
    expect(sessionWantsDrillIntro({ reviewLearning: true })).toBe(true);
  });
  it('is false for Smart Mix / daily meanings', () => {
    expect(sessionWantsDrillIntro({})).toBe(false);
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
});
