/* @vitest-environment jsdom */
import './__testReactGlobal.js';
import React, { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';

vi.mock('./audio.js', () => ({
  speakSentence: vi.fn(),
  stopSpeaking: vi.fn(),
}));

vi.mock('./learnerTruth.js', () => ({
  creditSentenceDiscovery: (grades) => ({
    understood: grades.filter((g) => g.correct).length,
    missed: grades.filter((g) => !g.correct).length,
  }),
}));

vi.mock('./drillCards.jsx', () => ({
  hapticTap: vi.fn(),
}));
vi.mock('./uiSfx.js', () => ({
  playUiSfx: vi.fn(),
  playGradeSfx: vi.fn(),
}));

import SentenceDiscovery from './SentenceDiscovery.jsx';

const ITEMS = [
  { zh: '你好', py: 'nǐ hǎo', en: 'hello', wordId: 'w1', wordHanzi: '你' },
  { zh: '谢谢', py: 'xièxie', en: 'thanks', wordId: 'w2', wordHanzi: '谢' },
];

let container;
beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({
    matches: true, // reduced motion → skip curtain, start in play
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
  }));
});
afterEach(() => {
  if (container) { container.remove(); container = null; }
});

function render(props = {}) {
  container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  const onDone = vi.fn();
  act(() => {
    root.render(
      <SentenceDiscovery
        items={ITEMS}
        isDesktop
        onDone={onDone}
        {...props}
      />,
    );
  });
  return { container, onDone, root };
}

function press(key) {
  act(() => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  });
}

describe('SentenceDiscovery keyboard', () => {
  it('Space reveals, then 1/2 grades and advances', () => {
    const { container, onDone } = render();
    expect(container.textContent).toMatch(/Show meaning/);
    const kbd = container.querySelector('.mn-kbd-bar');
    expect(kbd).toBeTruthy();
    // Hint strip lives under the card panel, not inside it (Study shell pattern).
    expect(kbd.closest('.mn-card-lg')).toBeNull();
    expect(container.textContent).toMatch(/Space/);
    expect(container.textContent).toMatch(/reveal/);

    press(' ');
    expect(container.textContent).toMatch(/hello/);
    expect(container.textContent).toMatch(/Got it/);
    expect(container.textContent).toMatch(/missed/);
    expect(container.textContent).not.toMatch(/1 · Missed/);

    press('2'); // Got it → next card
    expect(container.textContent).toMatch(/Show meaning/);
    expect(container.textContent).toMatch(/谢谢|Final trial · 2/);

    press(' ');
    press('1'); // Missed on last → finish
    expect(onDone).toHaveBeenCalledWith({ understood: 1, missed: 1 });
  });
});
