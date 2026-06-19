// Yun's voice — xAI Grok TTS. Returns raw MP3 bytes for the given Chinese text.
// Auth: XAI_API_KEY (set in Vercel env for prod, .env for local dev).
//
// Pure synthesis logic only — the HTTP entrypoint + abuse guard live in the
// consolidated dispatcher api/ai.js (Vercel Hobby caps a deployment at 12
// Serverless Functions, so chat/expand/tts share one).

const XAI_TTS_URL = 'https://api.x.ai/v1/tts';
const DEFAULT_VOICE = 'eve';                       // Yun's warm multilingual voice
// Grok voices we allow callers to request. Includes the multilingual set plus
// Grok's dedicated native Mandarin (zh-CN) speakers — the listening drills pick
// from the native ones (see audio.js) for the best pronunciation model, while
// Yun's chat stays on the default. Any voice not in this list falls back to the
// default rather than erroring the whole synthesis. Discover via GET /v1/tts/voices.
const VOICES = [
  'eve', 'ara', 'rex', 'sal', 'leo',               // multilingual
  'jpi39icg', 'd18jlf6v', '33g9t0jl',              // native zh-CN: Jian, Hao, Xia
];

export async function synthesizeYun(text, speed = 1.0, voice = DEFAULT_VOICE) {
  const voiceId = VOICES.includes(voice) ? voice : DEFAULT_VOICE;
  const resp = await fetch(XAI_TTS_URL, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${process.env.XAI_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      text: text.slice(0, 2000),         // generous cap; Yun's lines are short
      voice_id: voiceId,
      language: 'zh',                     // Mandarin
      speed: Math.max(0.7, Math.min(1.5, speed)),
    }),
  });
  if (!resp.ok) {
    const detail = await resp.text().catch(() => '');
    const err = new Error(`xAI TTS ${resp.status}: ${detail.slice(0, 200)}`);
    err.status = resp.status;
    throw err;
  }
  return Buffer.from(await resp.arrayBuffer());
}
