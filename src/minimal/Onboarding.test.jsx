/* @vitest-environment jsdom */
import './__testReactGlobal.js';
import React, { act } from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';
import Onboarding from './Onboarding.jsx';
import { loadGame, saveGame, defaultStats } from '../utils/saveLoad.js';

let container;
afterEach(() => {
  if (container) { container.remove(); container = null; }
  try { localStorage.clear(); } catch { /* */ }
});

function renderOnboarding(props = {}) {
  container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(
      <Onboarding
        onDone={vi.fn()}
        {...props}
      />,
    );
  });
  return root;
}

describe('Onboarding', () => {
  it('opens on the brand and a spoken first word, not a skill lecture', () => {
    const root = renderOnboarding();
    expect(container.textContent).toContain('DuōMiàn');
    expect(container.textContent).toContain('你');
    expect(container.textContent).toMatch(/Reads .nǐ/i);
    expect(container.textContent).toMatch(/Means .you/i);
    expect(container.textContent).not.toMatch(/Six skills/);
    expect(container.textContent).not.toMatch(/Three maps/);
    expect(container.textContent).not.toMatch(/SRS/i);
    for (const glyph of ['意', '读', '听', '说', '声', '写']) {
      expect(container.textContent).toContain(glyph);
    }
    expect(container.textContent).toContain('Recall');
    expect(container.textContent).toContain('Production');
    expect(container.textContent).toContain('Phonetics');
    expect(container.textContent).toMatch(/long-term memory/);
    const play = container.querySelector('button[aria-label="Play pronunciation: 你"]');
    expect(play).toBeTruthy();
    expect(getComputedStyle(play).display).toBe('block');
    expect(play.style.maxWidth).toBe('280px');
    act(() => root.unmount());
  });

  it('Continue on welcome finishes onboarding and persists HSK 1', () => {
    const onDone = vi.fn();
    const root = renderOnboarding({ onDone });
    const cont = [...container.querySelectorAll('button')].find((b) => b.textContent === 'Continue');
    act(() => { cont.click(); });
    expect(onDone).toHaveBeenCalledTimes(1);
    const save = loadGame();
    expect(save.hskLevels).toEqual([1]);
    expect(save.hskFocusLevel).toBe(1);
    expect(save.srsMap).toEqual({});
    act(() => root.unmount());
  });

  it('finish never replaceSrsMap on a non-empty srsMap', () => {
    const seeded = {
      lastSeen: 42,
      recall: { repetitions: 3, interval: 1, easeFactor: 2.5, nextReview: 1, lastSeen: 42 },
    };
    saveGame({ 'ni-you': seeded }, defaultStats(), [2], { hskFocusLevel: 2 });
    expect(loadGame().srsMap['ni-you'].recall.repetitions).toBe(3);

    const onDone = vi.fn();
    const root = renderOnboarding({ onDone });
    const click = (label) => {
      const b = [...container.querySelectorAll('button')].find((el) => el.textContent.trim() === label);
      act(() => { b.click(); });
    };
    click('Continue');
    expect(onDone).toHaveBeenCalledTimes(1);
    const save = loadGame();
    expect(save.srsMap['ni-you']).toBeTruthy();
    expect(save.srsMap['ni-you'].recall.repetitions).toBe(3);
    expect(save.hskLevels).toEqual([2]);
    act(() => root.unmount());
  });

  it('phone Continue is a fixed 56px bar outside the enter transform', () => {
    const orig = window.matchMedia;
    window.matchMedia = (query) => ({
      matches: String(query).includes('719'),
      media: query,
      addEventListener() {},
      removeEventListener() {},
      addListener() {},
      removeListener() {},
    });
    const root = renderOnboarding();
    const bar = container.querySelector('.mn-onboard-continue');
    expect(bar).toBeTruthy();
    expect(bar.textContent).toBe('Continue');
    expect(bar.className).toBe('mn-onboard-continue');
    const enter = container.querySelector('.mn-enter');
    expect(enter).toBeTruthy();
    expect(enter.contains(bar)).toBe(false);
    act(() => root.unmount());
    window.matchMedia = orig;
  });

  it('locks the phone Continue bar and first-card stage against clip', () => {
    const css = readFileSync(join(process.cwd(), 'src/minimal/tokens.css'), 'utf8');
    const bar = css.slice(css.indexOf('.mn-onboard-continue {'), css.indexOf('.mn-onboard-continue {') + 700);
    expect(bar).toMatch(/position:\s*fixed/);
    expect(bar).toMatch(/min-height:\s*calc\(56px \+ env\(safe-area-inset-bottom/);
    expect(css).toMatch(/\.mn-stage\.mn-enter \{ animation-name: mn-fade; \}/);
    const phoneStage = css.slice(
      css.indexOf('.mn-app:not(.is-desktop) .mn-stage {'),
      css.indexOf('.mn-app:not(.is-desktop).is-session .mn-scroll {'),
    );
    expect(phoneStage).toMatch(/overflow-x:\s*clip/);
    expect(phoneStage).toMatch(/overflow-y:\s*auto/);
    expect(phoneStage).toMatch(/min-height:\s*calc\(100dvh/);
  });
});
