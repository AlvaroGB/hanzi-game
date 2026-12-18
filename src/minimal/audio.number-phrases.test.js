import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'fs';
import { numberPhraseTiers } from '../constants/numberPhrases.js';

vi.mock('../firebase', () => ({ authHeaders: async () => ({}) }));

const made = [];
class FakeAudio {
  constructor(src) {
    this.src = src; this.playbackRate = 1; this.volume = 1; this.paused = false;
    this.play = vi.fn(() => Promise.resolve()); this.pause = vi.fn(); this.addEventListener = vi.fn();
    made.push(this);
  }
}
const fetchMock = (clips) => vi.fn(async (url) => {
  if (url === '/audio/tts/manifest.json') return { ok: true, json: async () => ({ clips }) };
  if (url === '/audio/manifest.json') return { ok: true, json: async () => ({}) };
  if (url === '/audio/sentences-manifest.json') return { ok: true, json: async () => ({ lines: {} }) };
  throw new Error(`unexpected ${url}`);
});

describe('whole number phrases', () => {
  beforeEach(() => {
    vi.resetModules(); made.length = 0;
    globalThis.Audio = FakeAudio;
    globalThis.window = { speechSynthesis: { cancel: vi.fn(), getVoices: () => [], speak: vi.fn(), addEventListener: vi.fn() }, SpeechSynthesisUtterance: class {} };
  });
  afterEach(() => { delete globalThis.Audio; delete globalThis.window; delete globalThis.fetch; });

  it('looks up the manifest and plays the whole clip before composer/live TTS', async () => {
    globalThis.fetch = fetchMock({ '三点半': '三点半.mp3' });
    const { speakSentence, findNumberPhrase, __wakeClipForTests } = await import('./audio.js');
    expect(await findNumberPhrase('三点半')).toBe(`tts/${encodeURI('三点半.mp3')}`);
    expect(await findNumberPhrase('九点半')).toBeNull();
    await speakSentence('三点半');
    const urls = globalThis.fetch.mock.calls.map((c) => c[0]);
    expect(urls).not.toContain('/api/tts');
    expect(urls.some((u) => String(u).startsWith('/audio/numbers'))).toBe(false); // composer untouched
    const clips = made.filter((a) => a.src !== __wakeClipForTests());
    expect(clips).toHaveLength(1);
    expect(clips[0].src).toBe(`/audio/tts/${encodeURI('三点半.mp3')}`);
    expect(clips[0].playbackRate).toBe(1);
  });

  it('slow playback is playbackRate 0.75 on the same stored file, no live TTS', async () => {
    globalThis.fetch = fetchMock({ '四十五': '四十五.mp3' });
    const { speakSentence, __wakeClipForTests } = await import('./audio.js');
    await speakSentence('四十五', { rate: 0.75 });
    const urls = globalThis.fetch.mock.calls.map((c) => c[0]);
    expect(urls).not.toContain('/api/tts');
    const clips = made.filter((a) => a.src !== __wakeClipForTests());
    expect(clips).toHaveLength(1);
    expect(clips[0].src).toBe(`/audio/tts/${encodeURI('四十五.mp3')}`);
    expect(clips[0].playbackRate).toBe(0.75);
  });
});

describe('shipped tts manifest', () => {
  it('covers numbers 1–100, 1–99 块, every o’clock/half time and every date', () => {
    const m = JSON.parse(readFileSync('public/audio/tts/manifest.json', 'utf8'));
    const [numbers, yuan, timeBasic, dates, timeMin] = numberPhraseTiers();
    for (const t of [numbers, yuan, timeBasic, dates, timeMin]) {
      const missing = t.phrases.filter((p) => !m.clips[p]);
      expect(missing, t.name).toEqual([]);
    }
  });
});
