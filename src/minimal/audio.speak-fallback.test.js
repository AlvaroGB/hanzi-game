/* @vitest-environment jsdom */
// Proves the word-playback resolution order in src/minimal/audio.js `speak()`:
//   1. stored manifest MP3   → plays the file, no network TTS, no Web Speech
//   2. no stored clip        → on-demand Grok TTS (/api/tts), NOT Web Speech
//   3. no stored clip + pinyin hint → Grok is asked to speak the PINYIN, so
//      non-default readings (着_touch → "zháo") are pronounced correctly
//   4. Grok call fails        → Web Speech is the last resort
//
// This is the behavior the "any unbaked word plays via Grok, not the browser
// voice" change introduced; the collision case is the load-bearing correctness
// guarantee (a bare hanzi would get Grok's default reading).

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Grok TTS auth header helper — stubbed so no real Firebase/token work happens.
vi.mock('../firebase', () => ({ authHeaders: async () => ({ 'Content-Type': 'application/json' }) }));

const MANIFEST = { version: 1, words: { 好: 'words/abc123.mp3' }, readings: {}, sentences: {} };

let audioInstances;
let ttsBody;      // parsed JSON body of the last /api/tts POST
let ttsShouldFail;
let spokenUtterances;

function installGlobals() {
  audioInstances = [];
  ttsBody = null;
  ttsShouldFail = false;
  spokenUtterances = [];

  // fetch: serves the manifest and the /api/tts endpoint.
  globalThis.fetch = vi.fn(async (url, opts) => {
    if (String(url).includes('manifest.json')) {
      return { ok: true, json: async () => MANIFEST };
    }
    if (String(url).includes('/api/tts')) {
      ttsBody = JSON.parse(opts.body);
      if (ttsShouldFail) return { ok: false, status: 500, text: async () => 'boom' };
      return { ok: true, blob: async () => ({ size: 1234 }) };
    }
    throw new Error(`unexpected fetch ${url}`);
  });

  // Audio: record each constructed clip and its src; play() resolves immediately.
  globalThis.Audio = class {
    constructor(src) { this.src = src; this.playbackRate = 1; audioInstances.push(this); }
    play() { return Promise.resolve(); }
    pause() {}
    addEventListener() {}
  };

  globalThis.URL.createObjectURL = vi.fn(() => 'blob:mock-url');

  // Web Speech: record any utterance handed to speechSynthesis.speak().
  globalThis.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
  globalThis.window.speechSynthesis = {
    cancel: vi.fn(),
    getVoices: () => [],
    speak: vi.fn(u => spokenUtterances.push(u)),
  };
}

// Fresh module each test so the module-level manifest + ttsCache don't leak.
async function freshSpeak() {
  vi.resetModules();
  return (await import('./audio.js')).speak;
}

beforeEach(installGlobals);
afterEach(() => vi.restoreAllMocks());

describe('speak() word fallback order', () => {
  it('plays the stored MP3 when the word is in the manifest (no TTS, no Web Speech)', async () => {
    const speak = await freshSpeak();
    await speak('好');
    expect(audioInstances.at(-1).src).toBe('/audio/words/abc123.mp3');
    // /api/tts must not be called; Web Speech must not run.
    expect(globalThis.fetch).not.toHaveBeenCalledWith(expect.stringContaining('/api/tts'), expect.anything());
    expect(globalThis.window.speechSynthesis.speak).not.toHaveBeenCalled();
  });

  it('routes an unbaked word to Grok TTS (not Web Speech) using the hanzi by default', async () => {
    const speak = await freshSpeak();
    await speak('招'); // absent from MANIFEST.words
    expect(ttsBody).toEqual(expect.objectContaining({ text: '招' }));
    expect(audioInstances.at(-1).src).toBe('blob:mock-url'); // played the Grok blob
    expect(globalThis.window.speechSynthesis.speak).not.toHaveBeenCalled();
  });

  it('sends the PINYIN hint to Grok so a non-default reading is correct (着_touch → zháo)', async () => {
    const speak = await freshSpeak();
    await speak('着', { pinyin: 'zháo' }); // 着 absent from manifest → Grok path
    expect(ttsBody.text).toBe('zháo');     // NOT the bare hanzi (which would say "zhe")
    expect(globalThis.window.speechSynthesis.speak).not.toHaveBeenCalled();
  });

  it('falls back to Web Speech only when the Grok call fails', async () => {
    const speak = await freshSpeak();
    ttsShouldFail = true;
    await speak('招');
    // Grok was attempted...
    expect(ttsBody).not.toBeNull();
    // ...then Web Speech spoke the hanzi as last resort.
    expect(globalThis.window.speechSynthesis.speak).toHaveBeenCalledTimes(1);
    expect(spokenUtterances.at(-1).text).toBe('招');
  });
});
