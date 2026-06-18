// Yun's voice — xAI Grok TTS. Returns raw MP3 bytes for the given Chinese text.
// Auth: XAI_API_KEY (set in Vercel env for prod, .env for local dev).
import { applyGuards } from './_guard.js';

const XAI_TTS_URL = 'https://api.x.ai/v1/tts';
const VOICE_ID = 'eve';   // warm female voice; alts: ara, rex, sal, leo

export async function synthesizeYun(text, speed = 1.0) {
  const resp = await fetch(XAI_TTS_URL, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${process.env.XAI_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      text: text.slice(0, 2000),         // generous cap; Yun's lines are short
      voice_id: VOICE_ID,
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

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  // Abuse guard — origin allow-list, rate limit, optional Firebase auth.
  // Higher ceiling than chat: a single Tea House reply can fan out to several
  // short TTS calls.
  const guard = await applyGuards(req, res, { limit: 40 });
  if (!guard.ok) return;

  if (!process.env.XAI_API_KEY) {
    return res.status(500).json({ error: 'XAI_API_KEY not configured' });
  }

  try {
    const { text, speed = 1.0 } = req.body;
    if (!text) return res.status(400).json({ error: 'Missing text' });

    const audio = await synthesizeYun(text, speed);
    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Cache-Control', 'public, max-age=86400'); // cache 24h
    res.send(audio);
  } catch (err) {
    console.error('TTS API error:', err?.status, err?.message || err);
    return res.status(err?.status || 500).json({ error: 'TTS generation failed' });
  }
}
