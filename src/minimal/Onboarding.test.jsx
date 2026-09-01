/* @vitest-environment jsdom */
import './__testReactGlobal.js';
import React, { act } from 'react';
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
        onDoneToTones={vi.fn()}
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
    expect(container.textContent).toMatch(/nǐ/i);
    expect(container.textContent).not.toMatch(/Six skills/);
    expect(container.textContent).not.toMatch(/Three maps/);
    expect(container.textContent).not.toMatch(/SRS/i);
    for (const glyph of ['意', '读', '听', '说', '声', '写']) {
      expect(container.textContent).toContain(glyph);
    }
    expect(container.textContent).toContain('Recall');
    expect(container.textContent).toMatch(/long-term memory/);
    act(() => root.unmount());
  });

  it('offers word vs tones on the second step and persists HSK 1', () => {
    const onDone = vi.fn();
    const root = renderOnboarding({ onDone });
    const cont = [...container.querySelectorAll('button')].find((b) => b.textContent === 'Continue');
    act(() => { cont.click(); });
    expect(container.textContent).toMatch(/Where to begin/);
    expect(container.textContent).toMatch(/Start with a word/);
    expect(container.textContent).toMatch(/Start with tones/);
    expect(container.textContent).toMatch(/I know some/);
    expect(container.textContent).not.toMatch(/Save your progress/);
    const go = [...container.querySelectorAll('button')].find((b) => b.textContent === 'Meet your first word');
    act(() => { go.click(); });
    expect(onDone).toHaveBeenCalledTimes(1);
    const save = loadGame();
    expect(save.hskLevels).toEqual([1]);
    expect(save.hskFocusLevel).toBe(1);
    expect(save.srsMap).toEqual({});
    act(() => root.unmount());
  });

  it('hands off to ear training when tones are picked', () => {
    const onDoneToTones = vi.fn();
    const root = renderOnboarding({ onDoneToTones });
    const click = (label) => {
      const b = [...container.querySelectorAll('button')].find((el) => el.textContent.trim() === label);
      act(() => { b.click(); });
    };
    click('Continue');
    const ear = [...container.querySelectorAll('[role="radio"]')]
      .find((b) => /Start with tones/i.test(b.textContent));
    expect(ear).toBeTruthy();
    act(() => { ear.click(); });
    click('Warm up the ear');
    expect(onDoneToTones).toHaveBeenCalledTimes(1);
    act(() => root.unmount());
  });

  it('can start at HSK 2 without writing any studied words', async () => {
    const onDone = vi.fn();
    const root = renderOnboarding({ onDone });
    const click = (re) => {
      const b = [...container.querySelectorAll('button')].find((el) => re.test(el.textContent));
      act(() => { b.click(); });
    };
    click(/^Continue$/);
    click(/I know some/);
    expect(container.textContent).toMatch(/HSK 2/);
    click(/^HSK 2$/);
    click(/Meet your first word/);
    expect(container.textContent).toMatch(/Preparing|does not unlock|What does this mean/);
    expect(onDone).not.toHaveBeenCalled();
    expect(loadGame()?.srsMap || {}).toEqual({});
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
    click('Meet your first word');
    expect(onDone).toHaveBeenCalledTimes(1);
    const save = loadGame();
    expect(save.srsMap['ni-you']).toBeTruthy();
    expect(save.srsMap['ni-you'].recall.repetitions).toBe(3);
    expect(save.hskLevels).toEqual([2]);
    act(() => root.unmount());
  });
});
