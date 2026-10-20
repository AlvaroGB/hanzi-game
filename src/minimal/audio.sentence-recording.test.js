import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../firebase', () => ({
  authHeaders: async () => ({ 'Content-Type': 'application/json' }),
}));

const made = [];
class FakeAudio {
  constructor(src) {
    this.src = src;
    this.playbackRate = 1;
    this.volume = 1;
    this.paused = false;
    this.play = vi.fn(() => Promise.resolve());
    this.pause = vi.fn();
    this.addEventListener = vi.fn();
    made.push(this);
  }
}

describe('speakSentence recordings', () => {
  beforeEach(() => {
    vi.resetModules();
    made.length = 0;
    globalThis.Audio = FakeAudio;
    globalThis.window = {
      speechSynthesis: { cancel: vi.fn(), getVoices: () => [], speak: vi.fn(), addEventListener: vi.fn() },
      SpeechSynthesisUtterance: class {},
    };
  });

  afterEach(() => {
    delete globalThis.Audio;
    delete globalThis.window;
    delete globalThis.fetch;
  });

  it('plays the Grok recording and does not call live TTS', async () => {
    globalThis.fetch = vi.fn(async (url) => {
      if (url === '/audio/sentences-manifest.json') {
        return { ok: true, json: async () => ({ lines: { '我喝茶。': 'sentences-grok/abc.mp3' } }) };
      }
      throw new Error(`unexpected ${url}`);
    });
    const { speakSentence, __wakeClipForTests } = await import('./audio.js');
    await speakSentence('我喝茶。', { rate: 0.75 });
    const urls = globalThis.fetch.mock.calls.map((c) => c[0]);
    expect(urls).toEqual(['/audio/sentences-manifest.json']);
    const clips = made.filter((a) => a.src !== __wakeClipForTests());
    expect(clips).toHaveLength(1);
    expect(clips[0].src).toBe('/audio/sentences-grok/abc.mp3');
    expect(clips[0].playbackRate).toBe(0.75);
    expect(clips[0].play).toHaveBeenCalledTimes(1);
  });
});
