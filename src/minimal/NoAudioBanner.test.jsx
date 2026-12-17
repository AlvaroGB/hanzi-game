/* @vitest-environment jsdom */
import './__testReactGlobal.js';
import React, { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';

const state = { cur: null, subs: new Set() };
const retry = vi.fn();
vi.mock('./audio.js', () => ({
  getNoAudio: () => state.cur,
  subscribeNoAudio: (fn) => { state.subs.add(fn); return () => state.subs.delete(fn); },
  retryNoAudio: (...a) => retry(...a),
  dismissNoAudio: vi.fn(),
}));
import NoAudioBanner from './NoAudioBanner.jsx';

let container;
afterEach(() => { container?.remove(); container = null; });
const click = (label) => act(() => {
  [...container.querySelectorAll('button')].find((b) => b.textContent === label)
    .dispatchEvent(new MouseEvent('click', { bubbles: true }));
});

describe('NoAudioBanner', () => {
  it('shows Retry and Show text when sentence audio is unavailable', () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    act(() => createRoot(container).render(<NoAudioBanner />));
    expect(container.querySelector('[data-testid="no-audio-banner"]')).toBeNull();
    act(() => state.subs.forEach((fn) => fn({ text: '我喝茶。', opts: {} })));
    expect(container.querySelector('[data-testid="no-audio-text"]')).toBeNull();
    click('Show text');
    expect(container.querySelector('[data-testid="no-audio-text"]').textContent).toBe('我喝茶。');
    click('Retry');
    expect(retry).toHaveBeenCalled();
  });
});
