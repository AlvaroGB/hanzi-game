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
    expect(urls).not.toContain('/api/tts');
    const clips = made.filter((a) => a.src !== __wakeClipForTests());
    expect(clips).toHaveLength(1);
    expect(clips[0].src).toBe('/audio/sentences-grok/abc.mp3');
    expect(clips[0].playbackRate).toBe(0.75);
    expect(clips[0].play).toHaveBeenCalledTimes(1);
  });
});

describe('speakSentence fallback chain', () => {
  const manifestFetch = (main = {}) => vi.fn(async (url) => {
    if (url === '/audio/manifest.json') return { ok: true, json: async () => main };
    if (url === '/audio/sentences-manifest.json') return { ok: true, json: async () => ({ lines: {} }) };
    if (url === '/api/tts') return { ok: false, status: 500 };
    throw new Error(`unexpected ${url}`);
  });

  beforeEach(() => {
    vi.resetModules();
    made.length = 0;
    globalThis.Audio = FakeAudio;
    globalThis.SpeechSynthesisUtterance = class { };
  });
  afterEach(() => {
    delete globalThis.Audio;
    delete globalThis.window;
    delete globalThis.fetch;
    delete globalThis.SpeechSynthesisUtterance;
  });

  it('plays the stored manifest.sentences clip, slow via playbackRate, without live TTS', async () => {
    globalThis.window = { speechSynthesis: { cancel: vi.fn(), getVoices: () => [], speak: vi.fn(), addEventListener: vi.fn() } };
    globalThis.fetch = manifestFetch({ sentences: { '八个人。': 'sentences/aa.mp3' } });
    const { speakSentence, __wakeClipForTests } = await import('./audio.js');
    await speakSentence('八个人。', { rate: 0.75 });
    expect(globalThis.fetch.mock.calls.map((c) => c[0])).not.toContain('/api/tts');
    const clip = made.find((a) => a.src !== __wakeClipForTests());
    expect(clip.src).toBe('/audio/sentences/aa.mp3');
    expect(clip.playbackRate).toBe(0.75);
  });

  it('falls back to browser speech when live TTS fails', async () => {
    const speak = vi.fn((u) => u.onstart?.());
    globalThis.window = { speechSynthesis: { cancel: vi.fn(), getVoices: () => [], speak, addEventListener: vi.fn() } };
    globalThis.fetch = manifestFetch();
    const { speakSentence, getNoAudio } = await import('./audio.js');
    await speakSentence('没有录音。');
    expect(speak).toHaveBeenCalledTimes(1);
    expect(speak.mock.calls[0][0].lang).toBe('zh-CN');
    expect(getNoAudio()).toBeNull();
  });

  it('shows the no-audio state when every source fails, and Retry replays', async () => {
    globalThis.window = { speechSynthesis: { cancel: vi.fn(), getVoices: () => [], speak: vi.fn((u) => u.onerror?.()), addEventListener: vi.fn() } };
    globalThis.fetch = manifestFetch();
    const { speakSentence, getNoAudio, retryNoAudio } = await import('./audio.js');
    await speakSentence('没有录音。');
    expect(getNoAudio()).toMatchObject({ text: '没有录音。' });
    await retryNoAudio();
    expect(getNoAudio()).toMatchObject({ text: '没有录音。' });
    expect(globalThis.fetch.mock.calls.filter((c) => c[0] === '/api/tts').length).toBe(2);
  });
});
