/** @vitest-environment jsdom */
import './__testReactGlobal.js';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./audio.js', () => ({ speakSentence: vi.fn() }));
vi.mock('./uiSfx.js', () => ({ playGradeSfx: vi.fn() }));

import WordChainCard from './WordChainCard.jsx';

describe('WordChainCard', () => {
  let el;
  let root;

  beforeEach(() => {
    el = document.createElement('div');
    document.body.appendChild(el);
    root = createRoot(el);
    vi.useFakeTimers();
  });

  afterEach(() => {
    act(() => root.unmount());
    el.remove();
    vi.useRealTimers();
  });

  it('opens three choices after the first word, then locks the one that fits', async () => {
    await act(async () => {
      root.render(<WordChainCard word={{ id: 'x', hanzi: '我' }} chainId="tea" onDone={() => {}} />);
    });
    expect(el.querySelector('.mn-chain-token').textContent).toBe('我');
    await act(async () => { vi.advanceTimersByTime(700); });
    const correct = [...el.querySelectorAll('.mn-chain-choices button')].find((b) => b.textContent === '喝');
    expect(correct).toBeTruthy();
    expect(correct.disabled).toBe(false);
    await act(async () => { correct.click(); });
    await act(async () => { vi.advanceTimersByTime(500); });
    const locked = [...el.querySelectorAll('.mn-chain-token')].map((n) => n.textContent);
    expect(locked).toEqual(['我', '喝']);

    const tea = [...el.querySelectorAll('.mn-chain-choices button')].find((b) => b.textContent === '茶');
    await act(async () => { tea.click(); });
    await act(async () => { vi.advanceTimersByTime(500); });
    const sentence = el.querySelector('.mn-chain-sentence');
    expect(sentence.textContent).toBe('我喝茶。');
  });
});
