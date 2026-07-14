// Tiny audio adapter for the minimal UI.
// Tries the project's prerecorded audio first; falls back to Web Speech API.
// Both paths are best-effort — silent failure is fine for a learning prototype.

import { authHeaders } from '../firebase';

let audioManifest = null;

async function getManifest() {
  if (audioManifest !== null) return audioManifest;
  try {
    const res = await fetch('/audio/manifest.json');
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
  if (currentAudio) { try { currentAudio.pause(); } catch { /* already stopped */ } currentAudio = null; }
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
function claimPlayback() {
  stopCurrentAudio();
  return ++playGeneration;
}

export async function speak(hanzi, { rate = 1, wait = false } = {}) {
  if (!hanzi) return;
  // Claim exclusive playback (stops any in-progress audio, takes a generation id).
  const gen = claimPlayback();

  // Try prerecorded audio first
  try {
    const manifest = await getManifest();
    if (gen !== playGeneration) return; // superseded during manifest fetch
    const file = manifest?.words?.[hanzi] || manifest?.[hanzi];
    if (file) {
      const src = file.startsWith('/') ? file : `/audio/${file}`;
      const audio = new Audio(src);
      audio.playbackRate = rate;
      // Assign synchronously — no await between the gen check and here — so stop
      // stays exclusive (see claimPlayback).
      currentAudio = audio;
      await audio.play();
      if (gen !== playGeneration) { try { audio.pause(); } catch {} return; }
      if (wait) await new Promise(res => {
        audio.addEventListener('ended', res, { once: true });
        audio.addEventListener('pause', res, { once: true });
        audio.addEventListener('error', res, { once: true });
      });
      return;
    }
  } catch { /* fall through to Web Speech */ }

  // Fallback: Web Speech API
  if (gen !== playGeneration) return; // superseded before starting the fallback voice
  if (typeof window === 'undefined' || !window.speechSynthesis) return;
  const u = new SpeechSynthesisUtterance(hanzi);
  u.lang = 'zh-CN';
  u.rate = rate;
  const voice = pickChineseVoice();
  if (voice) u.voice = voice;
  if (wait) {
    await new Promise(res => { u.onend = res; u.onerror = res; window.speechSynthesis.speak(u); });
  } else {
    window.speechSynthesis.speak(u);
  }
}

// ── Tone-Gym syllables (pre-baked Grok TTS) ──────────────────────────────────
let syllableManifest = null;
async function getSyllableManifest() {
  if (syllableManifest !== null) return syllableManifest;
  try {
    const res = await fetch('/audio/syllables-manifest.json');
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
  const gen = claimPlayback();
  try {
    const manifest = await getSyllableManifest();
    if (gen !== playGeneration) return false;
    const file = manifest?.syllables?.[id];
    if (!file) return false;
    const src = file.startsWith('/') ? file : `/audio/${file}`;
    const audio = new Audio(src);
    audio.playbackRate = rate;
    currentAudio = audio;
    await audio.play();
    if (gen !== playGeneration) { try { audio.pause(); } catch {} return false; }
    if (wait) await new Promise(res => {
      audio.addEventListener('ended', res, { once: true });
      audio.addEventListener('pause', res, { once: true });
      audio.addEventListener('error', res, { once: true });
    });
    return true;
  } catch {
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
    const res = await fetch('/audio/phonetics-manifest.json');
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
  const gen = claimPlayback();
  try {
    const manifest = await getPhoneticsManifest();
    if (gen !== playGeneration) return false;
    const file = manifest?.foils?.[pinyin];
    if (!file) return false;
    const src = file.startsWith('/') ? file : `/audio/${file}`;
    const audio = new Audio(src);
    audio.playbackRate = rate;
    currentAudio = audio;
    await audio.play();
    if (gen !== playGeneration) { try { audio.pause(); } catch {} return false; }
    if (wait) await new Promise(res => {
      audio.addEventListener('ended', res, { once: true });
      audio.addEventListener('pause', res, { once: true });
      audio.addEventListener('error', res, { once: true });
    });
    return true;
  } catch {
    return false;
  }
}

// ── Yun's voice (xAI Grok TTS) ───────────────────────────────────────────────
// Yun's chat lines are free-form sentences with no prerecorded audio, so they go
// through the /api/tts endpoint (Grok, warm female zh voice) rather than the
// word-level manifest. Results are cached per-text for the session (object URLs)
// so replaying a line — or re-rendering — costs nothing. Any failure (offline,
// endpoint missing in a local build, billing) silently falls back to Web Speech.
const ttsCache = new Map(); // `${voice}::${text}` -> object URL

// `wait: true` resolves only once playback finishes (or is stopped) — used by
// the Tales "Play all" sequencer to chain lines back-to-back. Without it the
// promise resolves as soon as playback *starts*, matching tap-to-hear behaviour.
export async function speakYun(text, { rate = 1, fallback = true, voice, wait = false } = {}) {
  if (!text) return;
  // Claim exclusive playback so lines don't overlap. The /api/tts fetch below is
  // slow, making the supersede window large — the gen guard is what closes it.
  const gen = claimPlayback();

  try {
    // Cache by exact text + voice + speed: slow-mode audio is synthesised at the
    // requested speed server-side, so it can't share a cache entry with normal.
    const key = `${voice || 'eve'}::${rate}::${text}`;
    let url = ttsCache.get(key);
    if (!url) {
      const resp = await fetch('/api/tts', {
        method: 'POST',
        headers: await authHeaders(),
        body: JSON.stringify({ text, speed: rate, voice }),
      });
      if (!resp.ok) throw new Error(`TTS ${resp.status}`);
      const blob = await resp.blob();
      if (!blob.size) throw new Error('empty audio');
      url = URL.createObjectURL(blob);
      ttsCache.set(key, url);
    }
    if (gen !== playGeneration) return; // superseded during the TTS fetch
    const audio = new Audio(url);
    // Assign synchronously — no await between the gen check and here — so stop
    // stays exclusive (see claimPlayback).
    currentAudio = audio;
    await audio.play();
    if (gen !== playGeneration) { try { audio.pause(); } catch {} return; }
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
    console.warn(`Grok TTS failed (${err?.message || err}) — falling back to Web Speech`);
    if (fallback) await speak(text, { rate, wait });
  }
}

// Drill sentences vary the speaker so listening practice trains comprehension
// rather than over-fitting to one voice. We use Grok's dedicated native Mandarin
// (zh-CN) voices — better pronunciation models for learners than the multilingual
// voices speaking Chinese — across both genders and a couple of ages. The pick
// is deterministic per sentence (a tiny text hash → stable index), so a given
// sentence always sounds the same on replay while the drill as a whole has
// variety. Yun's default 'eve' is reserved for her chat persona.
const SENTENCE_VOICES = [
  'jpi39icg', // Jian — male, young
  'd18jlf6v', // Hao  — female, young
  '33g9t0jl', // Xia  — female, middle-aged
];

function voiceForText(text) {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) | 0;
  return SENTENCE_VOICES[Math.abs(h) % SENTENCE_VOICES.length];
}

// Whole-sentence playback for the listening drills. Prefer the prerecorded,
// loudness-normalized recording (public/audio/sentences/, keyed in the manifest
// by exact Chinese text) — it runs through the SAME speech pipeline and -18 LUFS
// target as the word audio, so the sample sentence sits at the same volume as the
// main term instead of the raw, un-levelled Grok output that caused the two to
// mismatch. Only normal-speed recordings are baked, so slow mode — and any
// sentence not yet in the manifest (e.g. freshly revised text) — falls back to
// on-demand Grok TTS (/api/tts, session-cached), with word-level Web Speech as a
// last resort. Falling back on a manifest miss means revised sentences are never
// stuck on stale audio: the new text simply isn't found and synthesises live.
export async function speakSentence(text, opts = {}) {
  if (!text) return;
  const { rate = 1, wait = false } = opts;
  // Claim exclusive playback up front — synchronously, before the manifest await —
  // so a rapid re-tap stops the previous sound immediately (the exclusivity
  // invariant that speak() also upholds). We then re-check `gen` after each await.
  const gen = claimPlayback();
  if (rate === 1) {
    try {
      const manifest = await getManifest();
      if (gen !== playGeneration) return; // superseded during manifest fetch
      const file = manifest?.sentences?.[text];
      if (file) {
        const src = file.startsWith('/') ? file : `/audio/${file}`;
        const audio = new Audio(src);
        // Assign synchronously — no await between the gen check and here — so stop
        // stays exclusive (see claimPlayback / speak()).
        currentAudio = audio;
        await audio.play();
        if (gen !== playGeneration) { try { audio.pause(); } catch {} return; }
        if (wait) await new Promise(res => {
          audio.addEventListener('ended', res, { once: true });
          audio.addEventListener('pause', res, { once: true });
          audio.addEventListener('error', res, { once: true });
        });
        return;
      }
    } catch { /* fall through to synthesis */ }
  }
  // No baked recording (or slow mode): synthesize on demand. speakYun re-claims
  // playback; guard against a tap that landed during the manifest await first.
  if (gen !== playGeneration) return;
  return speakYun(text, { voice: voiceForText(text), ...opts });
}

// ── Tales — per-speaker voices + saved (prerecorded) line audio ──────────────
// Voice-assignment logic is shared with the build-time generator — see
// src/utils/taleVoices.js. Re-exported here so existing imports keep working.
export { assignStoryVoices, voiceForSpeaker } from '../utils/taleVoices.js';

// Tale lines are stable content, so they're pre-generated once into static MP3s
// (scripts/generate-tale-audio.mjs → public/audio/tales/, manifest keyed by
// `voiceId::text`) and shipped with the app — no per-play API call, instant, and
// runtime-cached by the service worker. Slow-mode / any line missing from the
// manifest falls back to on-demand Grok TTS (speakYun), session-cached.
let taleManifest = null;
async function getTaleManifest() {
  if (taleManifest !== null) return taleManifest;
  try {
    const res = await fetch('/audio/tales-manifest.json');
    if (!res.ok) throw new Error('no tale manifest');
    const json = await res.json();
    taleManifest = json?.lines || json || {};
  } catch {
    taleManifest = {};
  }
  return taleManifest;
}

// Play a tale line: prefer the saved static file (normal speed), else synthesize.
export async function speakTale(text, { rate = 1, voice, wait = false, fallback = true } = {}) {
  if (!text) return;
  // Slow mode has no prerecorded file — go straight to on-demand synthesis.
  if (rate === 1) {
    try {
      const manifest = await getTaleManifest();
      const file = manifest[`${voice}::${text}`] || manifest[text];
      if (file) {
        // Manifest stores paths relative to /audio (e.g. "tales/<hash>.mp3").
        const src = file.startsWith('/') ? file : `/audio/${file}`;
        // Reuse the shared playback path so stop/overlap/wait all behave the same.
        return await playFile(src, { wait });
      }
    } catch { /* fall through to synthesis */ }
  }
  return speakYun(text, { rate, voice, wait, fallback });
}

// Play a static audio file with the same stop/overlap/await semantics as the
// rest of this module.
async function playFile(src, { wait = false } = {}) {
  // Claim exclusive playback (stops any in-progress audio, takes a generation id).
  const gen = claimPlayback();
  const audio = new Audio(src);
  // Assign synchronously — no await between the claim and here — so stop stays
  // exclusive (see claimPlayback).
  currentAudio = audio;
  await audio.play();
  if (gen !== playGeneration) { try { audio.pause(); } catch {} return; }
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
  stopCurrentAudio();
  playGeneration++;
}

// Pre-warm voices on first user gesture so the fallback works on Safari
if (typeof window !== 'undefined' && window.speechSynthesis) {
  // Some browsers populate voices async via 'voiceschanged'
  window.speechSynthesis.getVoices();
  window.speechSynthesis.addEventListener?.('voiceschanged', () => window.speechSynthesis.getVoices());
}
