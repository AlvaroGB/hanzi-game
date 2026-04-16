import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const flushPromises = async () => {
  await Promise.resolve();
  await Promise.resolve();
  await new Promise((resolve) => setTimeout(resolve, 0));
};

class FakeAudio {
  constructor(src) {
    this.src = src;
    this.preload = 'auto';
    this.currentTime = 0;
    this.duration = 1;
    this.volume = 1;
    this.playbackRate = 1;
    this.onended = null;
    this.onerror = null;
    this._listeners = new Map();
    this.play = vi.fn(() => Promise.resolve());
    this.pause = vi.fn();
  }

  addEventListener(type, handler) {
    this._listeners.set(type, handler);
  }

  removeEventListener(type) {
    this._listeners.delete(type);
  }
}

class FakeSpeechSynthesisUtterance {
  constructor(text) {
    this.text = text;
    this.lang = '';
    this.voice = null;
    this.volume = 1;
    this.rate = 1;
    this.pitch = 1;
    this.onend = null;
    this.onerror = null;
  }
}

describe('AudioSystem spoken playback locking', () => {
  let speechSynthesis;
  let consoleWarnSpy;
  let manifestFetchImpl;

  beforeEach(() => {
    vi.resetModules();
    consoleWarnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    speechSynthesis = {
      cancel: vi.fn(),
      getVoices: vi.fn(() => []),
      speak: vi.fn(),
    };

    globalThis.window = {
      speechSynthesis,
      SpeechSynthesisUtterance: FakeSpeechSynthesisUtterance,
      dispatchEvent: vi.fn(),
    };
    globalThis.Audio = FakeAudio;
    manifestFetchImpl = async () => ({
      ok: true,
      json: async () => ({
        words: { '你': 'words/ni.mp3' },
        sentences: { '你好': 'sentences/nihao.mp3' },
        cries: {},
        readings: {},
      }),
    });
    globalThis.fetch = vi.fn(async (url) => {
      if (url === '/audio/manifest.json') {
        return manifestFetchImpl(url);
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });
    globalThis.CustomEvent = class {
      constructor(type, init = {}) {
        this.type = type;
        this.detail = init.detail;
      }
    };
  });

  afterEach(() => {
    consoleWarnSpy.mockRestore();
    delete globalThis.window;
    delete globalThis.Audio;
    delete globalThis.fetch;
    delete globalThis.CustomEvent;
  });

  it('stops the current recording before starting another one', async () => {
    const { default: AudioSystem } = await import('./AudioSystem.js');
    await flushPromises();

    const firstAudio = AudioSystem.speak('你');
    expect(firstAudio.play).toHaveBeenCalledTimes(1);

    const secondAudio = AudioSystem.speakSentence('你好');
    expect(firstAudio.pause).toHaveBeenCalledTimes(1);
    expect(firstAudio.currentTime).toBe(0);
    expect(secondAudio.play).toHaveBeenCalledTimes(1);
  });

  it('cancels active speech synthesis before starting a recording', async () => {
    const { default: AudioSystem } = await import('./AudioSystem.js');
    await flushPromises();

    const ttsUtterance = AudioSystem.speak('missing');
    expect(ttsUtterance).toBeInstanceOf(FakeSpeechSynthesisUtterance);
    expect(speechSynthesis.speak).toHaveBeenCalledTimes(1);

    const cancelCallsBefore = speechSynthesis.cancel.mock.calls.length;
    const audio = AudioSystem.speak('你');
    expect(speechSynthesis.cancel.mock.calls.length).toBe(cancelCallsBefore + 1);
    expect(audio.play).toHaveBeenCalledTimes(1);
  });

  it('waits for the manifest before declaring a sentence recording missing', async () => {
    let resolveManifest;
    manifestFetchImpl = () => new Promise((resolve) => {
      resolveManifest = resolve;
    });

    const { default: AudioSystem } = await import('./AudioSystem.js');
    const playbackPromise = AudioSystem.speakSentence('你好');

    expect(playbackPromise).toBeInstanceOf(Promise);
    expect(window.dispatchEvent).not.toHaveBeenCalled();

    resolveManifest({
      ok: true,
      json: async () => ({
        words: { '你': 'words/ni.mp3' },
        sentences: { '你好': 'sentences/nihao.mp3' },
        cries: {},
        readings: {},
      }),
    });

    const audio = await playbackPromise;
    expect(audio).toBeInstanceOf(FakeAudio);
    expect(audio.play).toHaveBeenCalledTimes(1);
    expect(window.dispatchEvent).not.toHaveBeenCalled();
  });
});
