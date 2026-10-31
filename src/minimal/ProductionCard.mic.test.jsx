/* @vitest-environment jsdom */
// Mic session on the pronunciation card.
// network → unavailable message, no restart (Brave).
// early onend → restart, caption stays "Listening… tap to stop" (Chrome pause).
// not-allowed → permission message, no restart.
// no constructor → message immediately, self-grade copy, nothing constructed (Firefox).
import './__testReactGlobal.js';
import React, { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';

vi.mock('./audio.js', () => ({ speak: vi.fn() }));

const instances = [];
class FakeRecognition {
  constructor() {
    this.lang = '';
    this.continuous = false;
    this.interimResults = false;
    this.onresult = null;
    this.onerror = null;
    this.onend = null;
    this.start = vi.fn();
    this.stop = vi.fn();
    this.abort = vi.fn();
    instances.push(this);
  }
}

import ProductionCard from './ProductionCard.jsx';
import { MIC_LOG } from './micSession.js';

const WORD = { id: 'w1', hanzi: '你好', pinyin: 'nǐ hǎo', english: 'hello', hsk: 1 };

let container;
let root;
let log;

beforeEach(() => {
  instances.length = 0;
  log = vi.spyOn(console, 'info').mockImplementation(() => {});
  window.SpeechRecognition = FakeRecognition;
  delete window.webkitSpeechRecognition;
});

afterEach(() => {
  act(() => { root?.unmount(); });
  container?.remove();
  container = null;
  root = null;
  log.mockRestore();
  delete window.SpeechRecognition;
  delete window.webkitSpeechRecognition;
});

function render() {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => {
    root.render(<ProductionCard word={WORD} revealed={false} onAutoGrade={() => {}} />);
  });
}

function tapMic() {
  const mic = container.querySelector('button[aria-label]');
  act(() => { mic.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
}

describe('ProductionCard microphone', () => {
  it('shows the self-grade message immediately when SpeechRecognition is missing', () => {
    delete window.SpeechRecognition;
    render();
    expect(instances).toHaveLength(0);
    expect(container.textContent).toMatch(/isn't available in this browser/);
    expect(container.textContent).toMatch(/rate yourself/);
    expect(container.textContent).toMatch(/Chrome and Edge/);
    tapMic();
    expect(instances).toHaveLength(0);
    expect(container.textContent).toMatch(/isn't available in this browser/);
  });

  it('restarts after an early end and keeps the tap-to-stop caption', () => {
    render();
    tapMic();
    expect(instances).toHaveLength(1);
    expect(container.textContent).toMatch(/Listening… tap to stop/);
    expect(container.querySelector('button[aria-label="Listening… tap to stop"]')).toBeTruthy();
    expect(container.querySelector('button[aria-label]').disabled).toBe(false);

    act(() => { instances[0].onend(); });
    expect(instances).toHaveLength(2);
    expect(container.textContent).toMatch(/Listening… tap to stop/);
    expect(log.mock.calls.some((args) => args[0] === MIC_LOG && args[1] === 'restart')).toBe(true);
  });

  it('shows the unavailable message on a network error and does not restart', () => {
    render();
    tapMic();
    act(() => {
      instances[0].onerror({ error: 'network' });
      instances[0].onend();
    });
    expect(instances).toHaveLength(1);
    expect(container.textContent).toMatch(/isn't available in this browser/);
    expect(container.textContent).toMatch(/rate yourself/);
    expect(container.textContent).not.toMatch(/Listening… tap to stop/);
    expect(log.mock.calls.some((args) => args[0] === MIC_LOG && args[1] === 'error' && args[2] === 'network')).toBe(true);
  });

  it('shows a permission message and does not restart', () => {
    render();
    tapMic();
    act(() => {
      instances[0].onerror({ error: 'not-allowed' });
      instances[0].onend();
    });
    expect(instances).toHaveLength(1);
    expect(container.textContent).toMatch(/permission is blocked/i);
    expect(container.textContent).not.toMatch(/Listening… tap to stop/);
  });

  it('stops when tapped again', () => {
    render();
    tapMic();
    expect(container.textContent).toMatch(/Listening… tap to stop/);
    tapMic();
    expect(container.textContent).not.toMatch(/Listening… tap to stop/);
    expect(instances[0].abort).toHaveBeenCalled();
    act(() => { instances[0].onend(); });
    expect(instances).toHaveLength(1);
  });
});
