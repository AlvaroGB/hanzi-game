// Tiny audio adapter for the minimal UI.
// Tries the project's prerecorded audio first; falls back to Web Speech API.
// Both paths are best-effort — silent failure is fine for a learning prototype.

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

// Pre-warm voices on first user gesture so the fallback works on Safari
if (typeof window !== 'undefined' && window.speechSynthesis) {
  // Some browsers populate voices async via 'voiceschanged'
  window.speechSynthesis.getVoices();
  window.speechSynthesis.addEventListener?.('voiceschanged', () => window.speechSynthesis.getVoices());
}
