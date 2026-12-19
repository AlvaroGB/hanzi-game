import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync, existsSync } from 'fs';
import { grammarSayingTexts } from '../constants/grammarAudioTexts.js';
import { LEARNING_SAYINGS } from '../constants/learningSayings.js';

vi.mock('../firebase', () => ({ authHeaders: async () => ({}) }));

const made = [];
class FakeAudio {
  constructor(src) {
    this.src = src; this.playbackRate = 1; this.volume = 1; this.paused = false;
    this.play = vi.fn(() => Promise.resolve()); this.pause = vi.fn(); this.addEventListener = vi.fn();
    made.push(this);
  }
}
const readJson = (p) => JSON.parse(readFileSync(p, 'utf-8'));

describe('grammar examples + daily sayings: stored clips', () => {
  beforeEach(() => {
    vi.resetModules(); made.length = 0;
    globalThis.Audio = FakeAudio;
    globalThis.window = { speechSynthesis: { cancel: vi.fn(), getVoices: () => [], speak: vi.fn(), addEventListener: vi.fn() }, SpeechSynthesisUtterance: class {} };
  });
  afterEach(() => { delete globalThis.Audio; delete globalThis.window; delete globalThis.fetch; });

  const mockFetch = (lines) => vi.fn(async (url) => {
    if (url === '/audio/sentences-manifest.json') return { ok: true, json: async () => ({ lines }) };
    if (url === '/audio/manifest.json' || url === '/audio/tts/manifest.json') return { ok: false, status: 404, json: async () => ({}) };
    throw new Error(`unexpected ${url}`);
  });

  it('plays a stored saying clip at normal and slow rate with no live TTS', async () => {
    globalThis.fetch = mockFetch({ '学而时习之': 'sentences-grok/abc.mp3' });
    const { speakSentence } = await import('./audio.js');
    await speakSentence('学而时习之');
    await speakSentence('学而时习之', { rate: 0.75 });
    const clips = made.filter((a) => a.src === '/audio/sentences-grok/abc.mp3');
    expect(clips.map((a) => a.playbackRate)).toEqual([1, 0.75]);
    expect(globalThis.fetch.mock.calls.map((c) => c[0])).not.toContain('/api/tts');
  });

  it('falls back to live TTS only for an unrecorded line', async () => {
    globalThis.fetch = vi.fn(async (url) => {
      if (url === '/audio/sentences-manifest.json') return { ok: true, json: async () => ({ lines: {} }) };
      if (String(url).startsWith('/audio/')) return { ok: false, status: 404, json: async () => ({}) };
      return { ok: false, status: 500, json: async () => ({}), text: async () => '' };
    });
    const { speakSentence } = await import('./audio.js');
    await speakSentence('没有录音的句子').catch(() => {});
    expect(globalThis.fetch.mock.calls.map((c) => c[0])).toContain('/api/tts');
  });
});

describe('grammar/saying manifest coverage', () => {
  it('every grammar example and all 14 sayings has a stored file (or is owned by example-sentences / older manifests)', () => {
    expect(LEARNING_SAYINGS).toHaveLength(14);
    const lines = readJson('public/audio/sentences-manifest.json').lines;
    const main = readJson('public/audio/manifest.json').sentences || {};
    const tts = readJson('public/audio/tts/manifest.json').clips || {};
    const partF = new Set();
    (function walk(o) {
      if (Array.isArray(o)) o.forEach(walk);
      else if (o && typeof o === 'object') { if (typeof o.zh === 'string') partF.add(o.zh); Object.values(o).forEach(walk); }
    })(readJson('src/example-sentences.json'));
    const texts = grammarSayingTexts(partF);
    expect(texts.length).toBeGreaterThan(250);
    for (const zh of texts) {
      const rel = lines[zh] || main[zh] || tts[zh];
      expect(rel, zh).toBeTruthy();
      const abs = tts[zh] && !lines[zh] && !main[zh] ? `public/audio/tts/${tts[zh]}` : `public/audio/${rel}`;
      expect(existsSync(abs), abs).toBe(true);
    }
  });

  it('never lists a grammar/saying line that example-sentences.json owns', () => {
    const partF = new Set(['我喝水。']);
    expect(grammarSayingTexts(partF)).not.toContain('我喝水。');
  });
});
