// Tiny audio adapter for the minimal UI.
// Tries the project's prerecorded audio first; falls back to Web Speech API.
// Both paths are best-effort — silent failure is fine for a learning prototype.

import { authHeaders } from '../firebase';
import { voiceForSentence } from '../utils/sentenceVoices.js';
import { ttsClipCache } from './ttsClipCache.js';
import { mediaFetch, createMediaAudio } from '../utils/mediaHost.js';
import { composeNumberSentence, piecesForText } from './numberAudio.js';

let audioManifest = null;

async function getManifest() {
  if (audioManifest !== null) return audioManifest;
  try {
    const res = await mediaFetch('/audio/manifest.json');
    if (!res.ok) throw new Error('no manifest');
    audioManifest = await res.json();
  } catch {
    audioManifest = {};
  }
  return audioManifest;
}

function pickChineseVoice() {
  if (typeof window === 'undefined' || !window.speechSynthesis) return null;
  const voices = window.speechSynthesis.getVoices();
  // Prefer high-quality zh-CN voices
  return (
    voices.find(v => /zh[-_]CN/i.test(v.lang) && /female|tingting|mei-jia|li-mu/i.test(v.name)) ||
    voices.find(v => /zh[-_]CN/i.test(v.lang)) ||
    voices.find(v => /^zh/i.test(v.lang)) ||
    null
  );
}

let currentAudio = null;
// True only while currentAudio belongs to speakSentence (live TTS or a saved line).
// Autoplay uses this so a word or tale clip doesn't hold the next sentence back.
let currentIsSentence = false;
let currentPlayKey = null;
const fadingAudios = new Set();
const AUDIO_FADE_MS = 200;

function recordingKey(kind, id, rate = 1) {
  return `${kind}:${Number(rate) || 1}:${id}`;
}

function isRecordingActive(key) {
  if (!key || currentPlayKey !== key) return false;
  if (currentAudio) {
    if (fadingAudios.has(currentAudio)) return false;
    if (currentAudio.paused || currentAudio.ended) return false;
    return true;
  }
  // Claimed this key and still in-flight (manifest / TTS fetch, or Web Speech).
  return true;
}

async function waitForCurrentIfSame(key) {
  if (!isRecordingActive(key) || !currentAudio) return;
  const audio = currentAudio;
  await new Promise((res) => {
    audio.addEventListener('ended', res, { once: true });
    audio.addEventListener('pause', res, { once: true });
    audio.addEventListener('error', res, { once: true });
  });
}

function setCurrentAudio(audio, sentence = false) {
  currentAudio = audio;
  currentIsSentence = !!sentence;
}

function bindPlaybackLifetime(audio, gen, key) {
  const release = () => {
    if (playGeneration !== gen) return;
    if (currentPlayKey === key) currentPlayKey = null;
    if (currentAudio === audio) {
      currentAudio = null;
      currentIsSentence = false;
    }
  };
  audio.addEventListener('ended', release, { once: true });
  audio.addEventListener('error', release, { once: true });
}

function fadeOutAudio(audio) {
  if (!audio) return;
  if (fadingAudios.has(audio)) return;
  fadingAudios.add(audio);
  const startVol = typeof audio.volume === 'number' ? audio.volume : 1;
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    fadingAudios.delete(audio);
    try { audio.pause(); } catch { /* already stopped */ }
    try { audio.volume = startVol; } catch { /* not an HTMLAudioElement */ }
  };
  if (startVol <= 0.02 || typeof requestAnimationFrame !== 'function') {
    finish();
    return;
  }
  const t0 = (typeof performance !== 'undefined' ? performance.now() : Date.now());
  const watchdog = setTimeout(finish, AUDIO_FADE_MS + 40);
  const tick = (now) => {
    if (!fadingAudios.has(audio)) return;
    const t = Math.min(1, (now - t0) / AUDIO_FADE_MS);
    // Ease-out so the last bit of the word disappears instead of clipping.
    const gain = (1 - t) * (1 - t);
    try { audio.volume = startVol * gain; } catch { /* */ }
    if (t < 1) requestAnimationFrame(tick);
    else {
      clearTimeout(watchdog);
      finish();
    }
  };
  requestAnimationFrame(tick);
}

// Playback-exclusivity guard. Every playback path is async (manifest fetch,
// /api/tts fetch, audio.play()), so two rapid clicks can each stop a still-null
// currentAudio, both await, then both assign+play — orphaning the first audio
// (its reference overwritten, so it can never be paused) and playing two sounds
// at once. A monotonically increasing generation id closes that window: each
// playback path claims an id up front, and after every await it bails if a newer
// claim has superseded it. Mirrors src/systems/AudioSystem.js's _playbackRequestSeq.
let playGeneration = 0;

// The shared teardown: pause the current recording and cancel any Web Speech
// utterance. Factored out of the ~4 call sites that used to inline it.
function stopCurrentAudio() {
  if (currentAudio) {
    const outgoing = currentAudio;
    currentAudio = null;
    currentIsSentence = false;
    fadeOutAudio(outgoing);
  }
  if (typeof window !== 'undefined' && window.speechSynthesis) {
    try { window.speechSynthesis.cancel(); } catch { /* not supported */ }
  }
}

// Claim exclusive playback: stop whatever is playing and take a fresh generation
// id. The caller re-checks `gen !== playGeneration` after each await to detect a
// newer claim; the caller also assigns `currentAudio = audio` synchronously
// (no await) right before play(), so a competing claim either runs first (this
// path's gen check fails and it returns) or runs after (it sees currentAudio and
// pauses it) — never leaving two live audios.
//
// Same recording (same kind + text + rate) while it is still sounding — or still
// fetching — is a no-op: return null and leave the in-flight clip alone. A
// different recording still interrupts.
function claimPlayback(key) {
  if (isRecordingActive(key)) return null;
  stopCurrentAudio();
  currentPlayKey = key;
  return ++playGeneration;
}

/** Slow replay — ¾ speed. Half-speed was too dragged-out to be useful. */
export const SLOW_RATE = 0.75;

export async function speak(hanzi, { rate = 1, wait = false, rejectIfBlocked = false } = {}) {
  if (!hanzi) return;
  const key = recordingKey('word', hanzi, rate);
  const gen = claimPlayback(key);
  if (gen == null) {
    if (wait) await waitForCurrentIfSame(key);
    return;
  }

  // Try prerecorded audio first
  try {
    const manifest = await getManifest();
    if (gen !== playGeneration) return; // superseded during manifest fetch
    const file = manifest?.words?.[hanzi] || manifest?.[hanzi];
    if (file) {
      const src = file.startsWith('/') ? file : `/audio/${file}`;
      const audio = createMediaAudio(src);
      audio.playbackRate = rate;
      // Assign synchronously — no await between the gen check and here — so stop
      // stays exclusive (see claimPlayback).
      setCurrentAudio(audio, false);
      bindPlaybackLifetime(audio, gen, key);
      await audio.play();
      if (gen !== playGeneration) { fadeOutAudio(audio); return; }
      if (wait) await new Promise(res => {
        audio.addEventListener('ended', res, { once: true });
        audio.addEventListener('pause', res, { once: true });
        audio.addEventListener('error', res, { once: true });
      });
      return;
    }
  } catch (err) {
    // Autoplay can throw before the first gesture. Callers that will retry on
    // a tap want that signal instead of a silent speech-synthesis fallback.
    if (rejectIfBlocked && err?.name === 'NotAllowedError') throw err;
    /* fall through to Web Speech */
  }

  // Fallback: Web Speech API
  if (gen !== playGeneration) return; // superseded before starting the fallback voice
  if (typeof window === 'undefined' || !window.speechSynthesis) {
    if (currentPlayKey === key) currentPlayKey = null;
    return;
  }
  const u = new SpeechSynthesisUtterance(hanzi);
  u.lang = 'zh-CN';
  u.rate = rate;
  const voice = pickChineseVoice();
  if (voice) u.voice = voice;
  const release = () => {
    if (playGeneration === gen && currentPlayKey === key) currentPlayKey = null;
  };
  if (wait) {
    await new Promise((res) => {
      u.onend = () => { release(); res(); };
      u.onerror = () => { release(); res(); };
      window.speechSynthesis.speak(u);
    });
  } else {
    u.onend = release;
    u.onerror = release;
    window.speechSynthesis.speak(u);
  }
}

// ── Tone-Gym syllables (pre-baked Grok TTS) ──────────────────────────────────
let syllableManifest = null;
async function getSyllableManifest() {
  if (syllableManifest !== null) return syllableManifest;
  try {
    const res = await mediaFetch('/audio/syllables-manifest.json');
    if (!res.ok) throw new Error('no syllable manifest');
    syllableManifest = await res.json();
  } catch {
    syllableManifest = { syllables: {} };
  }
  return syllableManifest;
}

// True if a baked recording exists for this syllable/pair id. The UI gates its
// "recordings aren't generated yet" hint on THIS, not on speakSyllable's return —
// a play() rejection (e.g. autoplay blocked before the first tap) means the sound
// didn't start, not that the file is missing.
export async function hasSyllable(id) {
  if (!id) return false;
  const m = await getSyllableManifest();
  return !!m?.syllables?.[id];
}

// Play a pre-baked Tone-Gym syllable recording by id. Pre-baked Grok files ONLY —
// deliberately NO Web Speech fallback: isolated syllables (and non-words) don't
// voice reliably there, and the whole point of the drill is a faithful native
// recording. Returns true if a recording was found and started, false otherwise,
// so the UI can surface an "audio not generated yet" hint. Same exclusivity guard
// as speak().
export async function speakSyllable(id, { rate = 1, wait = false } = {}) {
  if (!id) return false;
  const key = recordingKey('syllable', id, rate);
  const gen = claimPlayback(key);
  if (gen == null) {
    if (wait) await waitForCurrentIfSame(key);
    return true;
  }
  try {
    const manifest = await getSyllableManifest();
    if (gen !== playGeneration) return false;
    const file = manifest?.syllables?.[id];
    if (!file) {
      if (currentPlayKey === key) currentPlayKey = null;
      return false;
    }
    const src = file.startsWith('/') ? file : `/audio/${file}`;
    const audio = createMediaAudio(src);
    audio.playbackRate = rate;
    setCurrentAudio(audio, false);
    bindPlaybackLifetime(audio, gen, key);
    await audio.play();
    if (gen !== playGeneration) { fadeOutAudio(audio); return false; }
    if (wait) await new Promise(res => {
      audio.addEventListener('ended', res, { once: true });
      audio.addEventListener('pause', res, { once: true });
      audio.addEventListener('error', res, { once: true });
    });
    return true;
  } catch {
    if (playGeneration === gen && currentPlayKey === key) currentPlayKey = null;
    return false;
  }
}

// ── Phonetics tone-foils (pre-baked Grok TTS) ────────────────────────────────
// The anchored phonetics drill plays a real word OR its tone-swapped foil (a
// NON-word, e.g. àiqíng → àiqīng) and asks which the learner heard. The foil has
// no entry in the word manifest, so it's baked separately (scripts/generate-
// phonetics-audio.mjs) into public/audio/phonetics/, keyed by the foil pinyin.
let phoneticsManifest = null;
async function getPhoneticsManifest() {
  if (phoneticsManifest !== null) return phoneticsManifest;
  try {
    const res = await mediaFetch('/audio/phonetics-manifest.json');
    if (!res.ok) throw new Error('no phonetics manifest');
    phoneticsManifest = await res.json();
  } catch {
    phoneticsManifest = { foils: {} };
  }
  return phoneticsManifest;
}

// True if a baked recording exists for this foil pinyin (the drill gates its
// "which did you hear" mode on this — no recording ⇒ no honest hearing test).
export async function hasPhoneticsFoil(pinyin) {
  if (!pinyin) return false;
  const m = await getPhoneticsManifest();
  return !!m?.foils?.[pinyin];
}

// Play a baked tone-foil recording. Pre-baked Grok files ONLY — no Web Speech
// fallback (a foil is a non-word; only a real recording is honest). Returns
// true if it found and started a recording, false otherwise.
export async function speakPhoneticsFoil(pinyin, { rate = 1, wait = false } = {}) {
  if (!pinyin) return false;
  const key = recordingKey('foil', pinyin, rate);
  const gen = claimPlayback(key);
  if (gen == null) {
    if (wait) await waitForCurrentIfSame(key);
    return true;
  }
  try {
    const manifest = await getPhoneticsManifest();
    if (gen !== playGeneration) return false;
    const file = manifest?.foils?.[pinyin];
    if (!file) {
      if (currentPlayKey === key) currentPlayKey = null;
      return false;
    }
    const src = file.startsWith('/') ? file : `/audio/${file}`;
    const audio = createMediaAudio(src);
    audio.playbackRate = rate;
    setCurrentAudio(audio, false);
    bindPlaybackLifetime(audio, gen, key);
    await audio.play();
    if (gen !== playGeneration) { fadeOutAudio(audio); return false; }
    if (wait) await new Promise(res => {
      audio.addEventListener('ended', res, { once: true });
      audio.addEventListener('pause', res, { once: true });
      audio.addEventListener('error', res, { once: true });
    });
    return true;
  } catch {
    if (playGeneration === gen && currentPlayKey === key) currentPlayKey = null;
    return false;
  }
}

// ── Yun's voice (xAI Grok TTS) ───────────────────────────────────────────────
// Yun's chat lines are free-form sentences with no prerecorded audio, so they go
// through the /api/tts endpoint (Grok, warm female zh voice) rather than the
// word-level manifest. Results are cached per-text for the session (object URLs)
// so replaying a line — or re-rendering — costs nothing. Any failure (offline,
// endpoint missing in a local build, billing) silently falls back to Web Speech.
const TTS_MEMORY_CAP = 300;
const ttsCache = new Map(); // `${voice}::${rate}::${text}` -> object URL
// In-flight blob fetches (a play or a prefetch), so the same line isn't requested twice.
const pendingClips = new Map(); // cacheKey -> Promise<Blob>
// Keys whose pending promise a speakYun play is currently awaiting. A newer
// prefetch must not abort those — the play still needs the blob.
const playWaiters = new Set();
// At most one sentence prefetch module-wide.
let activePrefetch = null; // { cacheKey, controller, promise }
// Bumped by every prefetchSentence call and by cancelSentencePrefetch, so a call
// still awaiting cache/auth checks can't start a fetch after a newer call or
// after the session ended.
let prefetchSeq = 0;

// `v2`: clips cached before the truncation guard (api/_ai/tts.js) may be cut
// off after the first syllable; the new prefix makes every device fetch fresh.
function clipCacheKey(voice, rate, text) {
  return `v2::${voice || 'eve'}::${rate}::${text}`;
}

function rememberClip(cacheKey, url) {
  if (ttsCache.has(cacheKey)) ttsCache.delete(cacheKey);
  while (ttsCache.size >= TTS_MEMORY_CAP) {
    const oldestKey = ttsCache.keys().next().value;
    if (oldestKey == null) break;
    const oldestUrl = ttsCache.get(oldestKey);
    ttsCache.delete(oldestKey);
    if (oldestUrl && oldestUrl !== currentAudio?.src) {
      try { URL.revokeObjectURL(oldestUrl); } catch { /* already revoked */ }
    }
  }
  ttsCache.set(cacheKey, url);
}

function adoptBlob(cacheKey, blob) {
  const existing = ttsCache.get(cacheKey);
  if (existing) {
    rememberClip(cacheKey, existing);
    return existing;
  }
  if (!blob || !blob.size) return null;
  const url = URL.createObjectURL(blob);
  rememberClip(cacheKey, url);
  return url;
}

// Fire-and-forget. Playback must not wait on Cache Storage, and a quota error
// must not fail the line the learner just tapped.
const noPersistBlobs = new WeakSet();
function persistClip(cacheKey, blob) {
  if (noPersistBlobs.has(blob)) return;
  try {
    const pending = ttsClipCache.put(cacheKey, blob);
    if (pending && typeof pending.catch === 'function') pending.catch(() => {});
  } catch { /* cache unavailable */ }
}

async function fetchTtsBlob({ text, rate, voice, signal, headers }) {
  const init = {
    method: 'POST',
    headers: headers || await authHeaders(),
    body: JSON.stringify({ text, speed: rate, voice }),
  };
  if (signal) init.signal = signal;
  const resp = await fetch('/api/tts', init);
  if (!resp.ok) throw new Error(`TTS ${resp.status}`);
  const blob = await resp.blob();
  if (!blob || !blob.size) throw new Error('empty audio');
  // Server retried and the clip is still cut off (api/_ai/tts.js): play it
  // this time, but never keep it in Cache Storage.
  if (resp.headers?.get?.('X-TTS-Truncated')) noPersistBlobs.add(blob);
  return blob;
}

// undefined = nothing in flight. null = the in-flight promise rejected (aborted).
async function takePendingBlob(cacheKey) {
  const pending = pendingClips.get(cacheKey);
  if (!pending) return undefined;
  playWaiters.add(cacheKey);
  try {
    return await pending;
  } catch {
    return null;
  } finally {
    playWaiters.delete(cacheKey);
  }
}

// Memory miss path. `persist` (sentence clips only) reads/writes Cache Storage.
async function loadClip(cacheKey, { text, rate, voice, persist }) {
  if (pendingClips.has(cacheKey)) {
    const blob = await takePendingBlob(cacheKey);
    const cached = ttsCache.get(cacheKey);
    if (cached) return cached;
    if (blob && blob.size) return adoptBlob(cacheKey, blob);
    // Rejected (prefetch aborted) — fall through and fetch for this play.
  }

  if (persist) {
    let diskBlob = null;
    try { diskBlob = await ttsClipCache.get(cacheKey); } catch { diskBlob = null; }
    const cached = ttsCache.get(cacheKey);
    if (cached) return cached;
    if (diskBlob && diskBlob.size) return adoptBlob(cacheKey, diskBlob);
  }

  const fetchPromise = fetchTtsBlob({ text, rate, voice });
  pendingClips.set(cacheKey, fetchPromise);
  playWaiters.add(cacheKey);
  try {
    const blob = await fetchPromise;
    const url = adoptBlob(cacheKey, blob);
    if (persist && url) persistClip(cacheKey, blob);
    return url;
  } finally {
    playWaiters.delete(cacheKey);
    if (pendingClips.get(cacheKey) === fetchPromise) pendingClips.delete(cacheKey);
  }
}

// `wait: true` resolves only once playback finishes (or is stopped) — used by
// the Tales "Play all" sequencer to chain lines back-to-back. Without it the
// promise resolves as soon as playback *starts*, matching tap-to-hear behaviour.
// `persist` / `sentence` are internal: speakSentence sets both so only example
// sentences hit the durable clip cache and count as "a sentence is playing".
export async function speakYun(text, { rate = 1, fallback = true, voice, wait = false, persist = false, sentence = false, rethrow = false } = {}) {
  if (!text) return;
  const key = recordingKey('yun', `${voice || 'eve'}::${text}`, rate);
  const gen = claimPlayback(key);
  if (gen == null) {
    if (wait) await waitForCurrentIfSame(key);
    return;
  }

  try {
    // Cache by exact text + voice + speed: slow-mode audio is synthesised at the
    // requested speed server-side, so it can't share a cache entry with normal.
    const cacheKey = clipCacheKey(voice, rate, text);
    let url = ttsCache.get(cacheKey);
    if (!url) {
      url = await loadClip(cacheKey, { text, rate, voice, persist });
      if (gen !== playGeneration) return; // superseded during the TTS fetch
    }
    if (!url) throw new Error('empty audio');
    const audio = new Audio(url);
    // Assign synchronously — no await between the gen check and here — so stop
    // stays exclusive (see claimPlayback). A memory hit never awaited above.
    setCurrentAudio(audio, sentence);
    bindPlaybackLifetime(audio, gen, key);
    await audio.play();
    if (gen !== playGeneration) { fadeOutAudio(audio); return; }
    if (wait) {
      // Resolve on natural end OR on pause (stopSpeaking pauses, which never
      // fires 'ended') so the sequencer can't hang on a cancelled line.
      await new Promise(res => {
        audio.addEventListener('ended', res, { once: true });
        audio.addEventListener('pause', res, { once: true });
        audio.addEventListener('error', res, { once: true });
      });
    }
  } catch (err) {
    // A superseded audio.play() rejects with AbortError and lands here — do NOT
    // start the fallback voice in that case, or we'd play over the newer line.
    if (gen !== playGeneration) return;
    // Surface the downgrade: a silent fallback here masked prod misconfig for
    // weeks (users heard the Web Speech voice with no error anywhere).
    if (rethrow) {
      // speakSentence owns the rest of the fallback chain. Keep the claim
      // (currentPlayKey) so a newer tap is still detected via err.gen.
      const failure = err instanceof Error ? err : new Error(String(err));
      failure.gen = gen;
      failure.key = key;
      throw failure;
    }
    console.warn(`Grok TTS failed (${err?.message || err}) — falling back to Web Speech`);
    if (fallback) await speak(text, { rate, wait });
    else if (playGeneration === gen && currentPlayKey === key) currentPlayKey = null;
  }
}

// Grok sentence recordings (scripts/generate-sentence-audio-xai.mjs).
// ElevenLabs clips under public/audio/sentences/ are not this manifest.
let sentenceManifest = null;
async function getSentenceManifest() {
  if (sentenceManifest !== null) return sentenceManifest;
  try {
    const res = await mediaFetch('/audio/sentences-manifest.json');
    if (!res.ok) throw new Error('no sentence manifest');
    sentenceManifest = await res.json();
  } catch {
    sentenceManifest = { lines: {} };
  }
  return sentenceManifest;
}

// 13 MPEG-2 Layer III frames × 96 bytes: header [FF F3 44 C4] + 92 zero bytes.
// 24 kHz mono 32 kbps, 24 ms/frame → ~312 ms of decodable silence. Phones and
// Bluetooth drop the first 100–300 ms when the output route wakes; this clip
// opens the route inside the tap gesture so the real sentence isn't clipped.
const WAKE_FRAME_BYTES = 96;
const WAKE_FRAME_COUNT = 13;
let wakeAudio = null;
let wakeObjectUrl = null;

function silentWakeFrames() {
  const bytes = new Uint8Array(WAKE_FRAME_COUNT * WAKE_FRAME_BYTES);
  for (let i = 0; i < WAKE_FRAME_COUNT; i += 1) {
    const offset = i * WAKE_FRAME_BYTES;
    bytes[offset] = 0xFF;
    bytes[offset + 1] = 0xF3;
    bytes[offset + 2] = 0x44;
    bytes[offset + 3] = 0xC4;
  }
  return bytes;
}

function primeOutputRoute() {
  try {
    if (typeof Blob !== 'function' || typeof Audio !== 'function') return;
    if (!globalThis.URL || typeof globalThis.URL.createObjectURL !== 'function') return;
    if (!wakeAudio) {
      const blob = new Blob([silentWakeFrames()], { type: 'audio/mpeg' });
      wakeObjectUrl = URL.createObjectURL(blob);
      wakeAudio = new Audio(wakeObjectUrl);
    }
    try { wakeAudio.currentTime = 0; } catch { /* not seekable yet */ }
    const played = wakeAudio.play();
    if (played && typeof played.catch === 'function') played.catch(() => {});
  } catch { /* autoplay policy or missing media APIs */ }
}

/** Object URL of the silent route-wake clip, once primed. Test hook. */
export function __wakeClipForTests() {
  return wakeObjectUrl;
}

// ── Sentence audio: fallback chain ───────────────────────────────────────────
// An exercise must never be left silently unsolvable. speakSentence tries, in
// order: (1) a whole stored clip (manifest.json `sentences`, then the Grok
// sentences-manifest), (2) gapless composed number pieces (numberAudio.js),
// (3) live /api/tts (cached for the session), (4) browser speechSynthesis
// zh-CN, (5) a visible "no audio" state (see NoAudioBanner) with Retry and
// Show text. Stored clips play slowly via playbackRate on the same file.
const noAudioListeners = new Set();
let noAudioState = null; // { text, opts } while the last sentence had no audio

export function getNoAudio() { return noAudioState; }
export function subscribeNoAudio(fn) {
  noAudioListeners.add(fn);
  return () => { noAudioListeners.delete(fn); };
}
function setNoAudio(next) {
  noAudioState = next;
  noAudioListeners.forEach((fn) => { try { fn(next); } catch { /* listener bug */ } });
}
export function dismissNoAudio() { if (noAudioState) setNoAudio(null); }
export function retryNoAudio() {
  const cur = noAudioState;
  if (!cur) return undefined;
  setNoAudio(null);
  return speakSentence(cur.text, cur.opts);
}

// public/audio/tts/manifest.json: { clips: { "<phrase>": "<file>" } } relative to /audio/tts.
let phraseManifest = null;
async function getPhraseManifest() {
  if (phraseManifest !== null) return phraseManifest;
  try {
    const res = await mediaFetch('/audio/tts/manifest.json');
    if (!res.ok) throw new Error('no phrase manifest');
    phraseManifest = await res.json();
  } catch {
    phraseManifest = { clips: {} };
  }
  return phraseManifest;
}
export async function findNumberPhrase(text) {
  const file = (await getPhraseManifest())?.clips?.[text];
  return file ? `tts/${encodeURI(file)}` : null;
}

// Whole-sentence stored clip path, or null. manifest.json `sentences` is keyed
// by exact sentence text → "sentences/<hash>.mp3" (relative to /audio).
async function findStoredSentence(text) {
  // Whole pre-recorded Numbers & time phrases (public/audio/tts) win first.
  const phrase = await findNumberPhrase(text);
  if (phrase) return phrase;
  // Grok recordings (sentences-manifest.json) before the legacy manifest, whose
  // `sentences` entries can point at files that were never shipped.
  const grok = await getSentenceManifest();
  if (grok?.lines?.[text]) return grok.lines[text];
  try {
    const main = await getManifest();
    return main?.sentences?.[text] || null;
  } catch { return null; }
}

// Browser voice. Resolves true once speech starts, false if it can't speak.
async function speakSentenceWebSpeech(text, { rate, wait, gen, key }) {
  if (typeof window === 'undefined' || !window.speechSynthesis || typeof SpeechSynthesisUtterance === 'undefined') return false;
  const voice = pickChineseVoice();
  // getVoices() can be empty until voiceschanged; only give up when voices are
  // loaded and none is Chinese.
  if (!voice && window.speechSynthesis.getVoices().length > 0) return false;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'zh-CN';
  u.rate = rate;
  if (voice) u.voice = voice;
  const release = () => {
    if (playGeneration === gen && currentPlayKey === key) currentPlayKey = null;
  };
  return new Promise((resolve) => {
    let settled = false;
    const settle = (ok) => { if (!settled) { settled = true; resolve(ok); } };
    const timer = setTimeout(() => settle(false), 2500);
    u.onstart = () => { clearTimeout(timer); if (!wait) settle(true); };
    u.onerror = () => { clearTimeout(timer); release(); settle(false); };
    u.onend = () => { clearTimeout(timer); release(); settle(true); };
    try { window.speechSynthesis.speak(u); } catch { clearTimeout(timer); settle(false); }
  });
}

export async function speakSentence(text, opts = {}) {
  if (!text) return;
  const { voice, rate = 1, wait = false, ...rest } = opts;
  const resolvedVoice = voice || voiceForSentence(text);
  // Sync, before any await, so the wake play() stays inside the tap gesture.
  // Skip when this exact clip is already in memory — it can start immediately.
  if (!ttsCache.has(clipCacheKey(resolvedVoice, rate, text))) primeOutputRoute();
  if (noAudioState) setNoAudio(null);

  // (1) whole pre-recorded clip
  const rel = await findStoredSentence(text);
  if (rel) {
    const src = rel.startsWith('/') ? rel : `/audio/${rel}`;
    try {
      await playFile(src, {
        wait,
        rate,
        key: recordingKey('sentence', text, rate),
        sentence: true,
      });
      return;
    } catch (err) {
      // Autoplay blocked: the learner's next tap plays it. Not a missing clip.
      if (err?.name === 'NotAllowedError') return;
      /* missing / undecodable file — keep falling back */
    }
  }

  // (2) composed pieces (numbers): gapless Web Audio from stored clips. Joins
  // the same exclusivity/fade machinery as a normal clip via the handle.
  if (piecesForText(text)) {
    const numKey = recordingKey('sentence-number', text, rate);
    const numGen = claimPlayback(numKey);
    if (numGen == null) { if (wait) await waitForCurrentIfSame(numKey); return; }
    let handled = false;
    try {
      handled = await composeNumberSentence(text, {
        rate,
        wait,
        isStale: () => numGen !== playGeneration,
        onHandle: (h) => { setCurrentAudio(h, true); bindPlaybackLifetime(h, numGen, numKey); },
      });
    } catch { /* composer must never break the chain */ }
    if (handled) return;
    if (playGeneration === numGen && currentPlayKey === numKey) currentPlayKey = null;
    if (numGen !== playGeneration) return;
  }

  // (3) live TTS, cached in memory + Cache Storage for the session.
  let gen = null;
  let key = null;
  try {
    await speakYun(text, {
      ...rest,
      voice: resolvedVoice,
      rate,
      wait,
      fallback: false,
      persist: true,
      sentence: true,
      rethrow: true,
    });
    return;
  } catch (err) {
    if (err?.name === 'NotAllowedError') return;
    gen = err?.gen ?? null;
    key = err?.key ?? null;
    if (gen != null && gen !== playGeneration) return; // a newer tap took over
    console.warn(`Sentence TTS failed (${err?.message || err}) — trying browser voice`);
  }

  // (4) browser speechSynthesis zh-CN
  if (gen == null) { key = recordingKey('sentence-web', text, rate); gen = claimPlayback(key); }
  if (gen != null && await speakSentenceWebSpeech(text, { rate, wait, gen, key })) return;
  if (gen != null && gen !== playGeneration) return;
  if (gen != null && playGeneration === gen && currentPlayKey === key) currentPlayKey = null;

  // (5) visible "no audio" state
  setNoAudio({ text, opts });
}

function sentenceManifestHas(text) {
  if (sentenceManifest == null) return false;
  const rel = sentenceManifest.lines && sentenceManifest.lines[text];
  return !!rel;
}

// Warm one sentence clip into memory + Cache Storage. Never plays, never touches
// the playback generation. At most one prefetch runs; a different key aborts the
// previous prefetch unless a play is already waiting on that blob.
export async function prefetchSentence(text, { rate = 1, voice } = {}) {
  const seq = ++prefetchSeq;
  const superseded = () => seq !== prefetchSeq;
  try {
    if (!text) return false;
    const resolvedVoice = voice || voiceForSentence(text);
    const cacheKey = clipCacheKey(resolvedVoice, rate, text);
    if (ttsCache.has(cacheKey)) return false;
    if (sentenceManifestHas(text)) return false;
    if (pendingClips.has(cacheKey)) return false;
    if (await ttsClipCache.has(cacheKey)) return false;
    // A play may have filled the memory map while has() was awaiting.
    if (ttsCache.has(cacheKey) || pendingClips.has(cacheKey)) return false;

    const headers = await authHeaders();
    if (!headers || !headers.Authorization) return false;
    if (superseded()) return false;
    if (ttsCache.has(cacheKey) || pendingClips.has(cacheKey)) return false;

    if (activePrefetch) {
      if (activePrefetch.cacheKey === cacheKey) return false;
      // Leave a prefetch that speakYun is blocked on; don't start a second one.
      if (playWaiters.has(activePrefetch.cacheKey)) return false;
      try { activePrefetch.controller.abort(); } catch { /* already aborted */ }
      if (pendingClips.get(activePrefetch.cacheKey) === activePrefetch.promise) {
        pendingClips.delete(activePrefetch.cacheKey);
      }
      activePrefetch = null;
    }

    const controller = new AbortController();
    const promise = fetchTtsBlob({
      text,
      rate,
      voice: resolvedVoice,
      signal: controller.signal,
      headers,
    });
    const slot = { cacheKey, controller, promise };
    activePrefetch = slot;
    pendingClips.set(cacheKey, promise);
    try {
      const blob = await promise;
      if (controller.signal.aborted) return false;
      if (!adoptBlob(cacheKey, blob)) return false;
      persistClip(cacheKey, blob);
      return true;
    } catch {
      return false;
    } finally {
      if (pendingClips.get(cacheKey) === promise) pendingClips.delete(cacheKey);
      if (activePrefetch === slot) activePrefetch = null;
    }
  } catch {
    return false;
  }
}

// Drop the in-flight prefetch (session end). Does not stop audio that is already
// playing — stopSpeaking owns that, and must not cancel a clip mid-utterance.
export function cancelSentencePrefetch() {
  prefetchSeq += 1;
  if (!activePrefetch) return;
  const slot = activePrefetch;
  activePrefetch = null;
  try { slot.controller.abort(); } catch { /* already aborted */ }
  if (pendingClips.get(slot.cacheKey) === slot.promise) pendingClips.delete(slot.cacheKey);
}

// ── Tales — per-speaker voices + saved (prerecorded) line audio ──────────────
// Voice-assignment logic is shared with the build-time generator — see
// src/utils/taleVoices.js. Re-exported here so existing imports keep working.
export { assignStoryVoices, voiceForSpeaker } from '../utils/taleVoices.js';

// Tale lines are stable content, so they're pre-generated once into static MP3s
// (scripts/generate-tale-audio.mjs → public/audio/tales/, manifest keyed by
// `voiceId::text`) and shipped with the app — no per-play API call, instant, and
// runtime-cached by the service worker. Slow mode uses playbackRate on the same
// file; any line missing from the manifest falls back to on-demand Grok TTS
// (speakYun), session-cached.
let taleManifest = null;
async function getTaleManifest() {
  if (taleManifest !== null) return taleManifest;
  try {
    const res = await mediaFetch('/audio/tales-manifest.json');
    if (!res.ok) throw new Error('no tale manifest');
    const json = await res.json();
    taleManifest = json?.lines || json || {};
  } catch {
    taleManifest = {};
  }
  return taleManifest;
}

// Play a tale line. Chain: (1) the stored recording for this speaker's voice —
// slow mode plays the SAME file with playbackRate (no live /api/tts call), then
// (2) on-demand Grok TTS / Web Speech via speakYun for any line not recorded.
export async function speakTale(text, { rate = 1, voice, wait = false, fallback = true } = {}) {
  if (!text) return;
  try {
    const manifest = await getTaleManifest();
    const file = manifest[`${voice}::${text}`] || manifest[text];
    if (file) {
      // Manifest stores paths relative to /audio (e.g. "tales/<hash>.mp3").
      const src = file.startsWith('/') ? file : `/audio/${file}`;
      // Reuse the shared playback path so stop/overlap/wait all behave the same.
      return await playFile(src, { wait, rate, key: recordingKey('tale', `${voice || ''}::${text}`, rate) });
    }
  } catch { /* fall through to synthesis */ }
  return speakYun(text, { rate, voice, wait, fallback });
}

// Play a static audio file with the same stop/overlap/await semantics as the
// rest of this module.
async function playFile(src, { wait = false, key = null, rate = 1, sentence = false } = {}) {
  const playKey = key || recordingKey('file', src, rate);
  const gen = claimPlayback(playKey);
  if (gen == null) {
    if (wait) await waitForCurrentIfSame(playKey);
    return;
  }
  const audio = createMediaAudio(src);
  audio.playbackRate = rate;
  // Assign synchronously — no await between the claim and here — so stop stays
  // exclusive (see claimPlayback).
  setCurrentAudio(audio, sentence);
  bindPlaybackLifetime(audio, gen, playKey);
  await audio.play();
  if (gen !== playGeneration) { fadeOutAudio(audio); return; }
  if (wait) await new Promise(res => {
    audio.addEventListener('ended', res, { once: true });
    audio.addEventListener('pause', res, { once: true });
    audio.addEventListener('error', res, { once: true });
  });
}

// Sequential conversation playback for the Tales reader. Plays each line with
// its assigned voice, waiting for one to finish before the next. Returns a
// promise that resolves when the whole run finishes or is stopped. `onLine(i)`
// fires before each line (and onLine(-1) when finished) so the UI can highlight.
let convoToken = 0;
export async function playConversation(lines = [], { rate = 1, onLine } = {}) {
  const token = ++convoToken;
  for (let i = 0; i < lines.length; i++) {
    if (token !== convoToken) return;       // superseded / stopped
    onLine?.(i);
    await speakTale(lines[i].text, { rate, voice: lines[i].voice, wait: true });
  }
  if (token === convoToken) onLine?.(-1);
}

// Stop a running conversation (and any single utterance). Bumping the token
// makes the in-flight loop bail after the current (now paused) line.
export function stopConversation() {
  convoToken++;
  stopSpeaking();
}

// Stop any in-progress speech (Grok audio or Web Speech). Used when leaving the
// Tea House or toggling Yun's voice off mid-utterance. Bumping the generation
// counter also invalidates any in-flight async playback — a pending TTS fetch
// that's about to play() sees a newer generation and bails, so leaving the Tea
// House mid-fetch never suddenly starts Yun's line.
export function stopSpeaking() {
  currentPlayKey = null;
  stopCurrentAudio();
  playGeneration++;
}

// Run `fn` once the current sentence clip is no longer audibly playing.
// Explicit taps still interrupt via speak/speakSentence — this only holds
// autoplay back. Returns cancel(), which stops `fn` from running.
// A pause from a newer claim bumps playGeneration *after* the element pauses,
// so the pause path re-checks on a microtask and skips fn when superseded.
export function whenSentenceIdle(fn) {
  const audio = currentAudio;
  const audible = !!(
    audio
    && currentIsSentence
    && !fadingAudios.has(audio)
    && !audio.paused
    && !audio.ended
  );
  if (!audible) {
    fn();
    return () => {};
  }
  const gen = playGeneration;
  let cancelled = false;
  let ran = false;
  const runIfCurrent = () => {
    if (ran || cancelled) return;
    if (playGeneration !== gen) return;
    ran = true;
    fn();
  };
  const onPause = () => { queueMicrotask(runIfCurrent); };
  audio.addEventListener('ended', runIfCurrent, { once: true });
  audio.addEventListener('error', runIfCurrent, { once: true });
  audio.addEventListener('pause', onPause, { once: true });
  return () => { cancelled = true; };
}

// Pre-warm voices on first user gesture so the fallback works on Safari
if (typeof window !== 'undefined' && window.speechSynthesis) {
  // Some browsers populate voices async via 'voiceschanged'
  window.speechSynthesis.getVoices();
  window.speechSynthesis.addEventListener?.('voiceschanged', () => window.speechSynthesis.getVoices());
}
