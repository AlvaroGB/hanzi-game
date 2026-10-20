// Regression tests for playback exclusivity in the minimal audio adapter.
//
// The bug these guard against: every playback path is async (manifest fetch,
// /api/tts fetch, audio.play()), so if the user starts recording B while
// recording A is still suspended at an await, A's later code could assign+play
// after B — orphaning A's reference and leaving TWO sounds playing at once.
// A generation guard (see audio.js) must ensure only the newest request ever
// reaches play(), regardless of recording type.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../firebase', () => ({
  authHeaders: async () => ({ 'Content-Type': 'application/json' }),
}));

// Walk the microtask queue plus one macrotask so chained awaits settle.
const flush = async () => {
  await Promise.resolve();
  await Promise.resolve();
  await new Promise((resolve) => setTimeout(resolve, 0));
};

const drainFade = async () => {
  const raf = globalThis.requestAnimationFrame;
  if (typeof raf !== 'function') return;
  for (let i = 0; i < 16; i++) {
    await new Promise((resolve) => raf(resolve));
  }
};

let audios;
class FakeAudio {
  constructor(src) {
    this.src = src;
    this.playbackRate = 1;
    this.volume = 1;
    this.paused = false;
    this.ended = false;
    this.play = vi.fn(() => { this.paused = false; this.ended = false; return Promise.resolve(); });
    this.pause = vi.fn(() => { this.paused = true; });
    this._listeners = new Map();
    audios.push(this);
  }
  addEventListener(type, handler) {
    const list = this._listeners.get(type) || [];
    list.push(handler);
    this._listeners.set(type, list);
  }
  removeEventListener(type, handler) {
    const list = (this._listeners.get(type) || []).filter((h) => h !== handler);
    this._listeners.set(type, list);
  }
  fire(type) {
    if (type === 'ended') {
      this.ended = true;
      this.paused = true;
    }
    for (const h of this._listeners.get(type) || []) h();
  }
}

class FakeUtterance {
  constructor(text) { this.text = text; }
}

// Count audios that were started and are still sounding (not paused). The whole
// point of the guard is that this never exceeds 1. The silent output-route wake
// clip is not part of exclusive playback — tests that speak a sentence set
// `wakeSrc` so it can be ignored.
let wakeSrc = () => null;
const playingNow = () => audios.filter((a) => {
  if (a.play.mock.calls.length === 0 || a.paused) return false;
  const wake = wakeSrc();
  return !wake || a.src !== wake;
});
const everPlayed = () => audios.filter((a) => a.play.mock.calls.length > 0);

describe('minimal audio.js playback exclusivity', () => {
  let speechSynthesis;
  let ttsDeferreds; // resolvers for pending /api/tts calls, in call order

  beforeEach(() => {
    vi.resetModules();
    audios = [];
    ttsDeferreds = [];
    wakeSrc = () => null;
    let blobSeq = 0;
    speechSynthesis = {
      cancel: vi.fn(),
      getVoices: vi.fn(() => []),
      speak: vi.fn(),
      addEventListener: vi.fn(),
    };
    globalThis.window = { speechSynthesis, SpeechSynthesisUtterance: FakeUtterance };
    globalThis.SpeechSynthesisUtterance = FakeUtterance;
    globalThis.Audio = FakeAudio;
    // Only stub object-URL creation — keep the native URL constructor intact.
    if (!globalThis.URL) globalThis.URL = {};
    globalThis.URL.createObjectURL = vi.fn(() => `blob:mock-${++blobSeq}`);
    globalThis.URL.revokeObjectURL = vi.fn();
    globalThis.fetch = vi.fn(async (url) => {
      if (url === '/audio/manifest.json') {
        return { ok: true, json: async () => ({ words: { '你': 'words/ni.mp3', '好': 'words/hao.mp3' } }) };
      }
      if (url === '/audio/tales-manifest.json') {
        return { ok: true, json: async () => ({ lines: {} }) };
      }
      if (url === '/api/tts') {
        // Pending until the test resolves it — this models the slow network
        // window during which a second click can arrive.
        return new Promise((resolve) => {
          ttsDeferreds.push(() => resolve({ ok: true, blob: async () => ({ size: 123 }) }));
        });
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });
  });

  afterEach(() => {
    delete globalThis.window;
    delete globalThis.SpeechSynthesisUtterance;
    delete globalThis.Audio;
    delete globalThis.fetch;
  });

  it('never lets a superseded TTS recording start once a newer one is requested', async () => {
    const { speakYun } = await import('./audio.js');

    // Click "First" — it suspends on the /api/tts fetch.
    speakYun('First', { fallback: false });
    await flush();
    expect(ttsDeferreds).toHaveLength(1);

    // Click "Second" before the first fetch returns.
    speakYun('Second', { fallback: false });
    await flush();
    expect(ttsDeferreds).toHaveLength(2);

    // Both fetches now come back. The first is stale and must never reach play().
    ttsDeferreds[0]();
    await flush();
    ttsDeferreds[1]();
    await flush();

    expect(everPlayed()).toHaveLength(1);
    expect(playingNow()).toHaveLength(1);
  });

  it('stops the previous word recording before the next one plays (any type)', async () => {
    const audioApi = await import('./audio.js');
    wakeSrc = () => audioApi.__wakeClipForTests();
    const { speak, speakSentence } = audioApi;

    await speak('你');
    await flush();
    const first = audios[audios.length - 1];
    expect(first.play).toHaveBeenCalledTimes(1);

    // A different recording type (sentence via TTS) supersedes the word.
    // The sentence path checks the Grok recording manifest first, so flush
    // that fetch before the word clip is asked to fade out.
    speakSentence('好', { fallback: false });
    await flush();
    await drainFade();
    expect(first.pause).toHaveBeenCalled();
    expect(first.paused).toBe(true);
    await flush();
    ttsDeferreds[0]();
    await flush();

    expect(playingNow()).toHaveLength(1);
  });

  it('does not retrigger the same recording while it is still playing', async () => {
    const { speak } = await import('./audio.js');

    await speak('你');
    await flush();
    const first = audios[audios.length - 1];
    expect(first.play).toHaveBeenCalledTimes(1);
    const started = audios.length;

    await speak('你');
    await flush();

    expect(audios).toHaveLength(started);
    expect(first.play).toHaveBeenCalledTimes(1);
    expect(first.pause).not.toHaveBeenCalled();
    expect(playingNow()).toHaveLength(1);
  });

  it('allows the same recording again only after it has finished', async () => {
    const { speak } = await import('./audio.js');

    await speak('你');
    await flush();
    const first = audios[audios.length - 1];
    first.fire('ended');

    await speak('你');
    await flush();

    expect(audios.length).toBeGreaterThan(1);
    expect(audios[audios.length - 1].play).toHaveBeenCalledTimes(1);
  });

  it('treats Slow as a different recording and interrupts the normal clip', async () => {
    const { speak, SLOW_RATE } = await import('./audio.js');

    await speak('你');
    await flush();
    const first = audios[audios.length - 1];

    await speak('你', { rate: SLOW_RATE });
    await drainFade();
    await flush();

    expect(first.pause).toHaveBeenCalled();
    expect(audios.length).toBeGreaterThan(1);
    expect(playingNow()).toHaveLength(1);
  });

  it('does not start a second TTS fetch for the same line while the first is in flight', async () => {
    const { speakYun } = await import('./audio.js');

    speakYun('Same line', { fallback: false });
    await flush();
    expect(ttsDeferreds).toHaveLength(1);

    speakYun('Same line', { fallback: false });
    await flush();
    expect(ttsDeferreds).toHaveLength(1);

    ttsDeferreds[0]();
    await flush();
    expect(everPlayed()).toHaveLength(1);
    expect(playingNow()).toHaveLength(1);
  });

  it('stopSpeaking invalidates an in-flight recording so it never starts', async () => {
    const { speakYun, stopSpeaking } = await import('./audio.js');

    speakYun('Yun line', { fallback: false });
    await flush();
    expect(ttsDeferreds).toHaveLength(1);

    stopSpeaking();
    ttsDeferreds[0]();
    await flush();

    expect(everPlayed()).toHaveLength(0);
  });
});
