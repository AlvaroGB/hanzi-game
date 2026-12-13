import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { voiceForSentence } from '../utils/sentenceVoices.js';

const { clipStore, puts, authState, putGate } = vi.hoisted(() => ({
  clipStore: new Map(),
  puts: [],
  authState: { headers: { 'Content-Type': 'application/json', Authorization: 'Bearer test' } },
  putGate: { block: null },
}));

vi.mock('../firebase', () => ({
  authHeaders: async () => ({ ...authState.headers }),
}));

vi.mock('./ttsClipCache.js', () => ({
  ttsClipCache: {
    async get(key) {
      return clipStore.has(key) ? clipStore.get(key) : null;
    },
    async put(key, blob) {
      puts.push([key, blob]);
      clipStore.set(key, blob);
      if (putGate.block) await putGate.block;
      return true;
    },
    async has(key) {
      return clipStore.has(key);
    },
  },
}));

const made = [];
class FakeAudio {
  constructor(src) {
    this.src = src;
    this.playbackRate = 1;
    this.volume = 1;
    this.paused = false;
    this.ended = false;
    this.currentTime = 0;
    this.play = vi.fn(() => {
      this.paused = false;
      this.ended = false;
      return Promise.resolve();
    });
    this.pause = vi.fn(() => {
      this.paused = true;
      this._emit('pause');
    });
    this._listeners = new Map();
    made.push(this);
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
  _emit(type) {
    for (const handler of [...(this._listeners.get(type) || [])]) handler();
  }
  fire(type) {
    if (type === 'ended') {
      this.ended = true;
      this.paused = true;
    }
    this._emit(type);
  }
}

function mp3Blob() {
  return new Blob([Uint8Array.of(1, 2, 3, 4, 5, 6, 7, 8)], { type: 'audio/mpeg' });
}

function cacheKey(text, rate = 1, voice) {
  return `v2::${voice || voiceForSentence(text)}::${rate}::${text}`;
}

const flush = async () => {
  await Promise.resolve();
  await Promise.resolve();
  await new Promise((resolve) => setTimeout(resolve, 0));
};

function ttsCalls() {
  return globalThis.fetch.mock.calls.filter((call) => call[0] === '/api/tts');
}

function sentenceAudios(wakeUrl) {
  return made.filter((audio) => audio.src !== wakeUrl);
}

describe('sentence clip cache, prefetch, and route wake', () => {
  let restoreUrl;

  beforeEach(() => {
    vi.resetModules();
    made.length = 0;
    clipStore.clear();
    puts.length = 0;
    putGate.block = null;
    authState.headers = { 'Content-Type': 'application/json', Authorization: 'Bearer test' };
    globalThis.Audio = FakeAudio;
    globalThis.window = {
      speechSynthesis: { cancel: vi.fn(), getVoices: () => [], speak: vi.fn(), addEventListener: vi.fn() },
      SpeechSynthesisUtterance: class {},
    };
    const previousCreate = globalThis.URL.createObjectURL;
    const previousRevoke = globalThis.URL.revokeObjectURL;
    let seq = 0;
    globalThis.URL.createObjectURL = vi.fn(() => `blob:sentence-${++seq}`);
    globalThis.URL.revokeObjectURL = vi.fn();
    restoreUrl = () => {
      globalThis.URL.createObjectURL = previousCreate;
      globalThis.URL.revokeObjectURL = previousRevoke;
    };
  });

  afterEach(() => {
    restoreUrl?.();
    delete globalThis.Audio;
    delete globalThis.window;
    delete globalThis.fetch;
  });

  it('fetches a sentence once and replays it from memory', async () => {
    globalThis.fetch = vi.fn(async (url) => {
      if (url === '/audio/sentences-manifest.json') {
        return { ok: true, json: async () => ({ lines: {} }) };
      }
      if (url === '/api/tts') {
        return { ok: true, blob: async () => mp3Blob() };
      }
      throw new Error(`unexpected ${url}`);
    });
    const { speakSentence, __wakeClipForTests } = await import('./audio.js');
    const text = '我喝茶。';
    await speakSentence(text);
    expect(ttsCalls()).toHaveLength(1);
    const wake = __wakeClipForTests();
    const first = sentenceAudios(wake).at(-1);
    expect(first.play).toHaveBeenCalledTimes(1);
    first.fire('ended');

    await speakSentence(text);
    expect(ttsCalls()).toHaveLength(1);
    const second = sentenceAudios(wake).at(-1);
    expect(second).not.toBe(first);
    expect(second.play).toHaveBeenCalledTimes(1);
    expect(second.src).toBe(first.src);
  });

  it('plays a persistent cache hit with no /api/tts request', async () => {
    const text = '我喝茶。';
    clipStore.set(cacheKey(text), mp3Blob());
    vi.resetModules();
    globalThis.fetch = vi.fn(async (url) => {
      if (url === '/audio/sentences-manifest.json') {
        return { ok: true, json: async () => ({ lines: {} }) };
      }
      throw new Error(`unexpected ${url}`);
    });
    const { speakSentence, __wakeClipForTests } = await import('./audio.js');
    await speakSentence(text);
    expect(globalThis.fetch.mock.calls.map((call) => call[0])).toEqual(['/audio/sentences-manifest.json']);
    const played = sentenceAudios(__wakeClipForTests()).filter((audio) => audio.play.mock.calls.length > 0);
    expect(played).toHaveLength(1);
  });

  it('writes the fetched clip under the sentence cache key without waiting on put', async () => {
    const text = '今天喝茶。';
    const key = cacheKey(text);
    let releasePut;
    putGate.block = new Promise((resolve) => { releasePut = resolve; });
    globalThis.fetch = vi.fn(async (url) => {
      if (url === '/audio/sentences-manifest.json') {
        return { ok: true, json: async () => ({ lines: {} }) };
      }
      if (url === '/api/tts') return { ok: true, blob: async () => mp3Blob() };
      throw new Error(`unexpected ${url}`);
    });
    const { speakSentence, __wakeClipForTests } = await import('./audio.js');
    const playing = speakSentence(text);
    for (let i = 0; i < 8; i += 1) await flush();
    const sentence = sentenceAudios(__wakeClipForTests()).find((audio) => audio.play.mock.calls.length > 0);
    expect(sentence).toBeTruthy();
    expect(puts.map((entry) => entry[0])).toEqual([key]);
    expect(puts[0][1]).toBeInstanceOf(Blob);
    releasePut();
    await playing;
  });

  it('keeps a single prefetch in flight and skips clips that are already cached', async () => {
    const pending = [];
    globalThis.fetch = vi.fn((url, opts) => {
      if (url !== '/api/tts') throw new Error(`unexpected ${url}`);
      return new Promise((resolve, reject) => {
        const signal = opts?.signal;
        const entry = { signal, resolve, reject };
        pending.push(entry);
        const fail = () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' }));
        if (signal?.aborted) fail();
        else signal?.addEventListener('abort', fail, { once: true });
      });
    });
    const { prefetchSentence } = await import('./audio.js');

    const cached = '已经缓存';
    clipStore.set(cacheKey(cached), mp3Blob());
    await expect(prefetchSentence(cached)).resolves.toBe(false);
    expect(globalThis.fetch).not.toHaveBeenCalled();

    const first = prefetchSentence('A');
    await flush();
    const second = prefetchSentence('B');
    await flush();
    expect(pending[0].signal.aborted).toBe(true);
    expect(pending.filter((entry) => !entry.signal.aborted)).toHaveLength(1);
    expect(made).toHaveLength(0);

    pending.find((entry) => !entry.signal.aborted).resolve({
      ok: true,
      blob: async () => mp3Blob(),
    });
    await Promise.all([first, second]);
    const callsAfter = globalThis.fetch.mock.calls.length;
    await expect(prefetchSentence('B')).resolves.toBe(false);
    expect(globalThis.fetch.mock.calls.length).toBe(callsAfter);
  });

  it('reuses a finished prefetch and joins an in-flight one', async () => {
    const text = '预取这一句。';
    const resolvers = [];
    globalThis.fetch = vi.fn((url) => {
      if (url === '/audio/sentences-manifest.json') {
        return Promise.resolve({ ok: true, json: async () => ({ lines: {} }) });
      }
      if (url === '/api/tts') {
        return new Promise((resolve) => {
          resolvers.push(() => resolve({ ok: true, blob: async () => mp3Blob() }));
        });
      }
      throw new Error(`unexpected ${url}`);
    });
    const { prefetchSentence, speakSentence, __wakeClipForTests } = await import('./audio.js');

    const pref = prefetchSentence(text);
    await flush();
    expect(resolvers).toHaveLength(1);
    resolvers[0]();
    await expect(pref).resolves.toBe(true);
    await speakSentence(text);
    expect(ttsCalls()).toHaveLength(1);
    expect(sentenceAudios(__wakeClipForTests()).some((audio) => audio.play.mock.calls.length > 0)).toBe(true);

    clipStore.clear();
    globalThis.fetch.mockClear();
    resolvers.length = 0;
    made.length = 0;
    vi.resetModules();
    const again = await import('./audio.js');
    const inflight = again.prefetchSentence(text);
    await flush();
    const playing = again.speakSentence(text);
    await flush();
    expect(globalThis.fetch.mock.calls.filter((call) => call[0] === '/api/tts')).toHaveLength(1);
    resolvers[0]();
    await Promise.all([inflight, playing]);
    expect(globalThis.fetch.mock.calls.filter((call) => call[0] === '/api/tts')).toHaveLength(1);
    expect(made.filter((audio) => audio.src !== again.__wakeClipForTests() && audio.play.mock.calls.length > 0)).toHaveLength(1);
  });

  it('does not prefetch for a guest', async () => {
    authState.headers = { 'Content-Type': 'application/json' };
    globalThis.fetch = vi.fn(() => {
      throw new Error('fetch should not be called');
    });
    const { prefetchSentence } = await import('./audio.js');
    await expect(prefetchSentence('游客不该请求')).resolves.toBe(false);
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it('cancelSentencePrefetch aborts the in-flight prefetch', async () => {
    let signal;
    globalThis.fetch = vi.fn((url, opts) => {
      if (url !== '/api/tts') throw new Error(`unexpected ${url}`);
      signal = opts?.signal;
      return new Promise((_resolve, reject) => {
        const fail = () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' }));
        if (signal?.aborted) fail();
        else signal?.addEventListener('abort', fail, { once: true });
      });
    });
    const { prefetchSentence, cancelSentencePrefetch } = await import('./audio.js');
    const pending = prefetchSentence('先别下了');
    await flush();
    expect(signal.aborted).toBe(false);
    cancelSentencePrefetch();
    expect(signal.aborted).toBe(true);
    await expect(pending).resolves.toBe(false);
  });

  it('a prefetch cancelled before its fetch starts never fetches (session ended mid-check)', async () => {
    globalThis.fetch = vi.fn(() => {
      throw new Error('fetch should not be called');
    });
    const { prefetchSentence, cancelSentencePrefetch } = await import('./audio.js');
    const pending = prefetchSentence('还没开始就结束');
    cancelSentencePrefetch(); // still awaiting cache/auth checks
    await expect(pending).resolves.toBe(false);
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it('only the newest of two rapid prefetch calls fetches', async () => {
    globalThis.fetch = vi.fn(async (url, opts) => {
      if (url !== '/api/tts') throw new Error(`unexpected ${url}`);
      return { ok: true, blob: async () => mp3Blob(), signal: opts?.signal };
    });
    const { prefetchSentence } = await import('./audio.js');
    const a = prefetchSentence('第一张卡');
    const b = prefetchSentence('第二张卡');
    await expect(a).resolves.toBe(false);
    await expect(b).resolves.toBe(true);
    expect(ttsCalls()).toHaveLength(1);
    expect(JSON.parse(ttsCalls()[0][1].body).text).toBe('第二张卡');
  });

  it('holds autoplay until the sentence ends, and drops it if playback moves on', async () => {
    globalThis.fetch = vi.fn(async (url) => {
      if (url === '/audio/sentences-manifest.json') {
        return { ok: true, json: async () => ({ lines: {} }) };
      }
      if (url === '/audio/manifest.json') {
        return { ok: true, json: async () => ({ words: { '你': 'words/ni.mp3' } }) };
      }
      if (url === '/api/tts') return { ok: true, blob: async () => mp3Blob() };
      throw new Error(`unexpected ${url}`);
    });
    const { speakSentence, speak, whenSentenceIdle, __wakeClipForTests } = await import('./audio.js');

    const idleNow = vi.fn();
    whenSentenceIdle(idleNow);
    expect(idleNow).toHaveBeenCalledTimes(1);

    await speak('你');
    const duringWord = vi.fn();
    whenSentenceIdle(duringWord);
    expect(duringWord).toHaveBeenCalledTimes(1);

    const word = made.at(-1);
    word.fire('ended');
    await speakSentence('句子还在放。');
    const sentence = sentenceAudios(__wakeClipForTests()).at(-1);
    expect(sentence.paused).toBe(false);

    const afterSentence = vi.fn();
    whenSentenceIdle(afterSentence);
    expect(afterSentence).not.toHaveBeenCalled();
    sentence.fire('ended');
    expect(afterSentence).toHaveBeenCalledTimes(1);
    sentence.fire('ended');
    expect(afterSentence).toHaveBeenCalledTimes(1);

    await speakSentence('另一句。');
    const live = sentenceAudios(__wakeClipForTests()).at(-1);
    const cancelled = vi.fn();
    const cancel = whenSentenceIdle(cancelled);
    cancel();
    live.fire('ended');
    await flush();
    expect(cancelled).not.toHaveBeenCalled();

    await speakSentence('会被打断。');
    const interrupted = sentenceAudios(__wakeClipForTests()).at(-1);
    const held = vi.fn();
    whenSentenceIdle(held);
    expect(held).not.toHaveBeenCalled();
    const bumped = speak('你');
    await flush();
    expect(held).not.toHaveBeenCalled();
    interrupted.fire('ended');
    await flush();
    expect(held).not.toHaveBeenCalled();
    await bumped;
  });

  it('primes the output route synchronously and does not let later speech pause it', async () => {
    const resolvers = [];
    globalThis.fetch = vi.fn((url) => {
      if (url === '/audio/sentences-manifest.json') {
        return Promise.resolve({ ok: true, json: async () => ({ lines: {} }) });
      }
      if (url === '/api/tts') {
        return new Promise((resolve) => {
          resolvers.push(() => resolve({ ok: true, blob: async () => mp3Blob() }));
        });
      }
      throw new Error(`unexpected ${url}`);
    });
    const { speakSentence, __wakeClipForTests } = await import('./audio.js');
    const firstPlay = speakSentence('未缓存甲');
    const wake = made[0];
    expect(wake).toBeTruthy();
    expect(wake.src).toBe(__wakeClipForTests());
    expect(wake.play).toHaveBeenCalledTimes(1);
    expect(resolvers).toHaveLength(0);

    await flush();
    expect(resolvers).toHaveLength(1);
    resolvers[0]();
    await firstPlay;
    expect(wake.pause).not.toHaveBeenCalled();

    const secondPlay = speakSentence('未缓存乙');
    expect(wake.play).toHaveBeenCalledTimes(2);
    expect(wake.pause).not.toHaveBeenCalled();
    expect(made.filter((audio) => audio.src === wake.src)).toHaveLength(1);
    await flush();
    expect(wake.pause).not.toHaveBeenCalled();
    resolvers[1]();
    await secondPlay;
    expect(wake.pause).not.toHaveBeenCalled();
  });
});
