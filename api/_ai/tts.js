// Yun's voice — xAI Grok TTS. Returns raw MP3 bytes for the given Chinese text.
// Auth: XAI_API_KEY (set in Vercel env for prod, .env for local dev).
//
// Pure synthesis logic only — the HTTP entrypoint + abuse guard live in the
// consolidated dispatcher api/ai.js (Vercel Hobby caps a deployment at 12
// Serverless Functions, so chat/expand/tts share one).

const XAI_TTS_URL = 'https://api.x.ai/v1/tts';
const DEFAULT_VOICE = 'eve';   // Yun's warm female chat voice

// Allow-list of xAI voice_ids we expose. Three are native zh-CN (best Mandarin
// quality); the rest are multilingual voices that still speak Mandarin acceptably
// and give the Tales reader per-speaker variety. Anything not on this list falls
// back to DEFAULT_VOICE so a bad client value can never reach xAI verbatim.
const ALLOWED_VOICES = new Set([
  'jpi39icg', // Jian — native zh-CN, male, young
  'd18jlf6v', // Hao  — native zh-CN, female, young
  '33g9t0jl', // Xia  — native zh-CN, female, middle-aged
  'ara', 'eve',               // multilingual female
  'leo', 'rex', 'sal',        // multilingual male
]);

export async function synthesizeYun(text, speed = 1.0, voice) {
  const voiceId = ALLOWED_VOICES.has(voice) ? voice : DEFAULT_VOICE;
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
