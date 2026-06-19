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

export async function speak(hanzi, { rate = 1 } = {}) {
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
  window.speechSynthesis.speak(u);
}

// ── Yun's voice (xAI Grok TTS) ───────────────────────────────────────────────
// Yun's chat lines are free-form sentences with no prerecorded audio, so they go
// through the /api/tts endpoint (Grok, warm female zh voice) rather than the
// word-level manifest. Results are cached per-text for the session (object URLs)
// so replaying a line — or re-rendering — costs nothing. Any failure (offline,
// endpoint missing in a local build, billing) silently falls back to Web Speech.
const ttsCache = new Map(); // `${voice}::${text}` -> object URL

export async function speakYun(text, { rate = 1, fallback = true, voice } = {}) {
  if (!text) return;
  // Stop anything already playing so lines don't overlap.
  if (currentAudio) { try { currentAudio.pause(); } catch { /* already stopped */ } currentAudio = null; }
  if (typeof window !== 'undefined' && window.speechSynthesis) {
    try { window.speechSynthesis.cancel(); } catch { /* not supported */ }
  }

  try {
    const key = `${voice || 'eve'}::${text}`;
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
    audio.playbackRate = rate;
    currentAudio = audio;
    await audio.play();
  } catch {
    if (fallback) await speak(text, { rate });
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
