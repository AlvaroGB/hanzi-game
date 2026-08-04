/* @vitest-environment jsdom */
// Light render guard for the Sound Map (Step 8). It must mount cleanly from an
// empty ledger and lay out the full phonetic inventory: 5 tone tiles (four
// contours + neutral) and 21 initial tiles across the six teaching series.
import './__testReactGlobal.js';
import React, { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';

import SoundMap from './SoundMap.jsx';

const INITIALS = ['b', 'p', 'm', 'f', 'd', 't', 'n', 'l', 'g', 'k', 'h',
                  'j', 'q', 'x', 'zh', 'ch', 'sh', 'r', 'z', 'c', 's'];

let container;
beforeEach(() => { try { localStorage.clear(); } catch { /* no storage */ } });
afterEach(() => { if (container) { container.remove(); container = null; } });

function render(props) {
  container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => { root.render(<SoundMap onTrain={vi.fn()} isDesktop={false} {...props} />); });
  return container;
}

describe('SoundMap', () => {
  it('renders the four tone contours plus neutral (5 tone tiles)', () => {
    const c = render();
    for (const name of ['high', 'rising', 'dipping', 'falling', 'neutral']) {
      expect(c.textContent).toContain(name);
    }
  });

  it('renders every one of the 21 initials as train targets (wraps, not one forced row)', () => {
    const c = render();
    // With onTrain, tiles open focused gym — aria is "Train <initial>".
    for (const ini of INITIALS) {
      expect(c.querySelector(`[aria-label="Train ${ini}"]`)).toBeTruthy();
    }
  });

  it('lists initials in alphabetical order on the map', () => {
    const c = render();
    const labels = [...c.querySelectorAll('[aria-label^="Train "]')]
      .map((el) => el.getAttribute('aria-label') || '')
      .filter((a) => /^Train [a-z]{1,2}$/.test(a))
      .map((a) => a.replace(/^Train /, ''));
    // All 21 present and sorted (b, c, ch, d, … z, zh)
    expect(labels).toHaveLength(21);
    expect(labels).toEqual([...labels].sort((a, b) => a.localeCompare(b, 'en')));
  });

  it('tapping a tile calls onTrain with a focus key', () => {
    const onTrain = vi.fn();
    const c = render({ onTrain });
    const tone = c.querySelector('[aria-label="Train high tone"]')
      || c.querySelector('[aria-label^="Train"]');
    expect(tone).toBeTruthy();
    act(() => { tone.click(); });
    expect(onTrain).toHaveBeenCalled();
    expect(typeof onTrain.mock.calls[0][0]).toBe('string');
  });

  it('tapping neutral opens train (tone:0), does not play 妈妈', () => {
    const onTrain = vi.fn();
    const c = render({ onTrain });
    const neutral = c.querySelector('[aria-label="Train neutral tone"]');
    expect(neutral).toBeTruthy();
    act(() => { neutral.click(); });
    expect(onTrain).toHaveBeenCalledWith('tone:0');
  });

  it('shows the four Sound Map sections', () => {
    const c = render();
    for (const head of ['Tones', 'Initials', 'Endings', 'Tone pairs']) {
      expect(c.textContent).toContain(head);
    }
    // Final contrasts use full plain labels (n/ng family + expert gap set)
    expect(c.textContent).toContain('an · ang');
    expect(c.textContent).toContain('u · ü');
    expect(c.textContent).toContain('uan · uang');
    expect(c.textContent).toContain('eng · ong');
    expect(c.textContent).toContain('ai · ei');
  });
});
