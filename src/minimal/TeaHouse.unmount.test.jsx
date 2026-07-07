/* @vitest-environment jsdom */
// Regression guard for Bug 9: Tea House reply updates state / speaks after nav.
//
// requestReply() fetches Yun's reply (with a retry chain) then calls setMessages,
// setFacts, setError and speakYun. If the learner leaves the Tea House while the
// request is in flight, the resolved reply must NOT append a message, speak over
// another tab, or setState (React warning). The fix guards the whole post-await
// chain (and the inter-attempt backoff) behind a mountedRef.
import './__testReactGlobal.js';
import React, { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';

const speakYun = vi.fn();
const stopSpeaking = vi.fn();
vi.mock('./audio.js', () => ({ speakYun: (...a) => speakYun(...a), stopSpeaking: (...a) => stopSpeaking(...a) }));

vi.mock('../utils/saveLoad.js', () => ({ loadGame: () => ({ srsMap: {} }) }));
vi.mock('./data.js', () => ({ creditChatProduction: vi.fn(), isStudied: () => false }));
vi.mock('../firebase', () => ({ authHeaders: async () => ({ 'Content-Type': 'application/json' }), logEvent: vi.fn() }));

// yunMemory: return empty history/facts and no queued events so we start clean.
const saveHistory = vi.fn();
vi.mock('./yunMemory.js', () => ({
  loadFacts: () => [],
  mergeFacts: (f) => f,
  removeFact: () => [],
  clearFacts: vi.fn(),
  loadHistory: () => [],
  saveHistory: (...a) => saveHistory(...a),
  clearHistory: vi.fn(),
  takePendingYunEvents: () => [],
}));

import TeaHouse from './TeaHouse.jsx';

let container, root, resolveFetch;

beforeEach(() => {
  speakYun.mockClear();
  stopSpeaking.mockClear();
  saveHistory.mockClear();
  // jsdom doesn't implement Element.scrollTo (used by the auto-scroll effect).
  window.HTMLElement.prototype.scrollTo = window.HTMLElement.prototype.scrollTo || vi.fn();
  global.fetch = vi.fn(() => new Promise((res) => { resolveFetch = () => res({
    ok: true,
    json: async () => ({ content: '你好！', pinyin: 'Nǐ hǎo!', english: 'Hi!', newWords: [], suggestions: [], correction: null, learnedFacts: [] }),
  }); }));
});

afterEach(() => {
  act(() => { root?.unmount(); });
  if (container) { container.remove(); container = null; }
  root = null;
  vi.restoreAllMocks();
});

function render() {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => { root.render(<TeaHouse isDesktop={false} />); });
}

// Type into the composer and click Send to kick off requestReply. fetchYunReply
// awaits authHeaders() before it calls fetch, so the fetch only fires a microtask
// after the click — flush a couple of microtasks here so callers can assert on
// fetch (and so the mock's resolveFetch is assigned) once send() has reached it.
async function sendMessage(text) {
  const input = container.querySelector('input');
  act(() => {
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    setter.call(input, text);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  const sendBtn = [...container.querySelectorAll('button')].find(b => b.textContent === 'Send');
  await act(async () => {
    sendBtn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await Promise.resolve();
    await Promise.resolve();
  });
}

describe('TeaHouse async cleanup (Bug 9)', () => {
  it('does NOT speak or append a reply after the component unmounts mid-request', async () => {
    render();
    await sendMessage('你好');
    expect(global.fetch).toHaveBeenCalledTimes(1);
    const historyWritesBefore = saveHistory.mock.calls.length;

    // Learner leaves the Tea House before Yun replies.
    act(() => { root.unmount(); root = null; });
    expect(stopSpeaking).toHaveBeenCalled(); // existing unmount cleanup cuts audio

    // Reply resolves after unmount — must be swallowed: no TTS, no new history write.
    const warn = vi.spyOn(console, 'error').mockImplementation(() => {});
    await act(async () => { resolveFetch(); await Promise.resolve(); await Promise.resolve(); });
    expect(speakYun).not.toHaveBeenCalled();
    // No further saveHistory (which would mean setMessages appended the reply).
    expect(saveHistory.mock.calls.length).toBe(historyWritesBefore);
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it('DOES speak and append the reply when still mounted', async () => {
    render();
    await sendMessage('你好');
    await act(async () => { resolveFetch(); await Promise.resolve(); await Promise.resolve(); });
    expect(speakYun).toHaveBeenCalledWith('你好！');
    // Reply bubble rendered.
    expect(container.textContent).toContain('你好！');
  });
});
