import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync, existsSync } from 'fs';
import { assignStoryVoices } from '../utils/taleVoices.js';

vi.mock('../firebase', () => ({ authHeaders: async () => ({}) }));

const made = [];
class FakeAudio {
  constructor(src) {
    this.src = src; this.playbackRate = 1; this.volume = 1; this.paused = false;
    this.play = vi.fn(() => Promise.resolve()); this.pause = vi.fn(); this.addEventListener = vi.fn();
    made.push(this);
  }
}
const fetchMock = (lines) => vi.fn(async (url) => {
  if (url === '/audio/tales-manifest.json') return { ok: true, json: async () => ({ lines }) };
  throw new Error(`unexpected ${url}`);
});

describe('tale stored clips', () => {
  beforeEach(() => {
    vi.resetModules(); made.length = 0;
    globalThis.Audio = FakeAudio;
    globalThis.window = { speechSynthesis: { cancel: vi.fn(), getVoices: () => [], speak: vi.fn(), addEventListener: vi.fn() }, SpeechSynthesisUtterance: class {} };
  });
  afterEach(() => { delete globalThis.Audio; delete globalThis.window; delete globalThis.fetch; });

  it('looks up the clip by the speaker voice and plays it at normal rate', async () => {
    globalThis.fetch = fetchMock({ 'jpi39icg::你好！': 'tales/a.mp3', 'd18jlf6v::你好！': 'tales/b.mp3' });
    const { speakTale } = await import('./audio.js');
    await speakTale('你好！', { voice: 'd18jlf6v' });
    expect(made).toHaveLength(1);
    expect(made[0].src).toBe('/audio/tales/b.mp3');
    expect(made[0].playbackRate).toBe(1);
  });

  it('slow mode plays the stored file with playbackRate and makes no live TTS call', async () => {
    globalThis.fetch = fetchMock({ 'jpi39icg::你好！': 'tales/a.mp3' });
    const { speakTale } = await import('./audio.js');
    await speakTale('你好！', { voice: 'jpi39icg', rate: 0.75 });
    expect(made).toHaveLength(1);
    expect(made[0].src).toBe('/audio/tales/a.mp3');
    expect(made[0].playbackRate).toBe(0.75);
    expect(globalThis.fetch.mock.calls.map((c) => c[0])).not.toContain('/api/tts');
  });

  it('falls back to live TTS only when the line is not recorded', async () => {
    globalThis.fetch = vi.fn(async (url) => {
      if (url === '/audio/tales-manifest.json') return { ok: true, json: async () => ({ lines: {} }) };
      return { ok: false, status: 500, json: async () => ({}), text: async () => '' };
    });
    const { speakTale } = await import('./audio.js');
    await speakTale('没有录音', { voice: 'rex', rate: 0.75 }).catch(() => {});
    expect(globalThis.fetch.mock.calls.map((c) => c[0])).toContain('/api/tts');
  });
});

describe('tale manifest coverage', () => {
  it('every story line has a stored clip under its assigned voice', () => {
    const stories = JSON.parse(readFileSync('src/stories.json', 'utf-8'));
    const lines = JSON.parse(readFileSync('public/audio/tales-manifest.json', 'utf-8')).lines;
    for (const story of stories) {
      const voices = assignStoryVoices(story.sentences || []);
      for (const l of story.sentences || []) {
        const voice = voices[l.speaker] || '33g9t0jl';
        const rel = lines[`${voice}::${l.zh}`];
        expect(rel, `${voice}::${l.zh}`).toBeTruthy();
        expect(existsSync(`public/audio/${rel.split('?')[0]}`)).toBe(true);
      }
    }
  });
});
