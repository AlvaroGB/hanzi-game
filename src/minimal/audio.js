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

export async function speak(hanzi, { rate = 1, wait = false } = {}) {
  if (!hanzi) return;
  // Stop any in-progress playback
  if (currentAudio) { try { currentAudio.pause(); } catch { /* already stopped */ } currentAudio = null; }
  if (typeof window !== 'undefined' && window.speechSynthesis) {
    try { window.speechSynthesis.cancel(); } catch { /* not supported */ }
  }

  // Try prerecorded audio first
  try {
    const manifest = await getManifest();
    const file = manifest?.words?.[hanzi] || manifest?.[hanzi];
    if (file) {
      const src = file.startsWith('/') ? file : `/audio/${file}`;
      const audio = new Audio(src);
      audio.playbackRate = rate;
      currentAudio = audio;
      await audio.play();
      if (wait) await new Promise(res => {
        audio.addEventListener('ended', res, { once: true });
        audio.addEventListener('pause', res, { once: true });
        audio.addEventListener('error', res, { once: true });
      });
      return;
    }
  } catch { /* fall through to Web Speech */ }

  // Fallback: Web Speech API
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
  // Stop anything already playing so lines don't overlap.
  if (currentAudio) { try { currentAudio.pause(); } catch { /* already stopped */ } currentAudio = null; }
  if (typeof window !== 'undefined' && window.speechSynthesis) {
    try { window.speechSynthesis.cancel(); } catch { /* not supported */ }
  }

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
    const audio = new Audio(url);
    currentAudio = audio;
    await audio.play();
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

// Whole-sentence playback for the listening drills. The browser's Web Speech
// API mangles connected Chinese speech (the "terrible quality" learners hear),
// so route full sentences through Grok TTS — the same /api/tts path as Yun —
// with word-level Web Speech only as a last-resort fallback. This is on-demand
// and cached per session: nothing is prerecorded, so revising a sentence never
// leaves stale audio behind (the cache is keyed by the exact text + voice).
export async function speakSentence(text, opts = {}) {
  if (!text) return;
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
  if (currentAudio) { try { currentAudio.pause(); } catch { /* already stopped */ } currentAudio = null; }
  if (typeof window !== 'undefined' && window.speechSynthesis) {
    try { window.speechSynthesis.cancel(); } catch { /* not supported */ }
  }
  const audio = new Audio(src);
  currentAudio = audio;
  await audio.play();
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
// Tea House or toggling Yun's voice off mid-utterance.
export function stopSpeaking() {
  if (currentAudio) { try { currentAudio.pause(); } catch { /* already stopped */ } currentAudio = null; }
  if (typeof window !== 'undefined' && window.speechSynthesis) {
    try { window.speechSynthesis.cancel(); } catch { /* not supported */ }
  }
}

// Pre-warm voices on first user gesture so the fallback works on Safari
if (typeof window !== 'undefined' && window.speechSynthesis) {
  // Some browsers populate voices async via 'voiceschanged'
  window.speechSynthesis.getVoices();
  window.speechSynthesis.addEventListener?.('voiceschanged', () => window.speechSynthesis.getVoices());
}
