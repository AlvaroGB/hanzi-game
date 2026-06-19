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
  } catch {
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

// ── Tales — per-speaker voices ───────────────────────────────────────────────
// A dialogue reads far less robotically when each character has their own voice
// and, above all, the right gender — 爸爸 should sound like a man. xAI ships only
// three native zh-CN voices (one male, two female), so we widen each gender pool
// with multilingual voices that still speak Mandarin acceptably. Voices are
// assigned per story by first appearance, age-appropriate and distinct, so a
// given character sounds the same every line while the cast as a whole varies.
const MALE_VOICES = [
  'jpi39icg', // Jian — native zh-CN, young  (preferred for young males)
  'rex', 'sal', 'leo', // multilingual males (used for additional / older males)
];
const FEMALE_VOICES = [
  'd18jlf6v', // Hao — native zh-CN, young
  '33g9t0jl', // Xia — native zh-CN, middle-aged
  'ara',      // multilingual female (third distinct female)
];

// Substring cues on the speaker label. Order matters only for clarity; matching
// is "any substring present". Roles with no gender cue fall back to a stable
// hash so an unnamed "顾客" still keeps one consistent voice within a story.
const FEMALE_CUES = ['妈', '母', '女', '妹', '姐', '奶', '姑', '阿姨', '婶', '婆', '太太', '女士', '小姐'];
const MALE_CUES   = ['爸', '父', '儿', '哥', '弟', '爷', '叔', '伯', '先生', '男', '老板'];
// Younger-sounding roles prefer the young voice in each pool.
const YOUNG_CUES  = ['儿', '女儿', '妹', '弟', '哥', '姐', '学生', '同学', '孩', '小', '宝'];

function hashStr(str) {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0;
  return Math.abs(h);
}

function genderOf(label) {
  const has = (cues) => cues.some(c => label.includes(c));
  if (has(FEMALE_CUES)) return 'f';
  if (has(MALE_CUES)) return 'm';
  return hashStr(label) % 2 === 0 ? 'f' : 'm'; // stable coin-flip for neutral roles
}

const isYoung = (label) => YOUNG_CUES.some(c => label.includes(c));

// Build speaker → voiceId for one story's sentences. Distinct speakers of the
// same gender get distinct voices where the pool allows; young roles take the
// front (native) voice of their pool first.
export function assignStoryVoices(sentences = []) {
  const order = [];
  const seen = new Set();
  for (const s of sentences) {
    const sp = (s.speaker || '').trim();
    if (sp && !seen.has(sp)) { seen.add(sp); order.push(sp); }
  }
  const usedM = new Set();
  const usedF = new Set();
  const map = {};
  for (const sp of order) {
    const pool = genderOf(sp) === 'f' ? FEMALE_VOICES : MALE_VOICES;
    const used = pool === FEMALE_VOICES ? usedF : usedM;
    // Prefer an unused voice; young roles take pool[0], others scan from the back
    // (multilingual / older) so the native young voice is reserved for the kids.
    const ranked = isYoung(sp) ? pool : [...pool.slice(1), pool[0]];
    let pick = ranked.find(v => !used.has(v)) || ranked[0];
    used.add(pick);
    map[sp] = pick;
  }
  return map;
}

// Resolve a single speaker label to a voice without story context (per-line
// tap when we still want the right gender). Falls back to a deterministic pick.
export function voiceForSpeaker(label) {
  const sp = (label || '').trim();
  if (!sp) return undefined;
  const pool = genderOf(sp) === 'f' ? FEMALE_VOICES : MALE_VOICES;
  return isYoung(sp) ? pool[0] : pool[Math.min(1, pool.length - 1)];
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
    await speakYun(lines[i].text, { rate, voice: lines[i].voice, wait: true });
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
