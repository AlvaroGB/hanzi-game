/* global Buffer, process */
// Yun's voice — xAI Grok TTS. Returns raw MP3 bytes for the given Chinese text.
// Auth: XAI_API_KEY (set in Vercel env for prod, .env for local dev).
//
// Pure synthesis logic only — the HTTP entrypoint + abuse guard live in the
// consolidated dispatcher api/ai.js (Vercel Hobby caps a deployment at 12
// Serverless Functions, so chat/expand/tts share one).

const XAI_TTS_URL = 'https://api.x.ai/v1/tts';
const DEFAULT_VOICE = '33g9t0jl';                  // Xia — native zh-CN female (mid-age); Yun's voice + fallback for unknown requests
// Highest MP3 the TTS API offers. Omitting output_format falls back to
// 24 kHz / 128 kbps. 48 kHz is the studio sample rate; 192 kbps is the
// maximum bit rate. Latency optimization stays 0 so the first chunk is not
// shortened at the cost of a seam.
const MAX_OUTPUT_FORMAT = { codec: 'mp3', sample_rate: 48000, bit_rate: 192000 };
// Grok voices callers may request. Multilingual set plus Grok's dedicated native
// Mandarin (zh-CN) speakers — the listening drills pick from the native ones
// (see src/minimal/audio.js) for the best pronunciation model. A voice not in
// this list falls back to DEFAULT_VOICE rather than erroring the whole synthesis.
// Discover available voices via GET https://api.x.ai/v1/tts/voices.
const VOICES = [
  'eve', 'ara', 'rex', 'sal', 'leo',               // multilingual
  'jpi39icg', 'd18jlf6v', '33g9t0jl',              // native zh-CN: Jian, Hao, Xia
];

// MPEG-1 Layer III bitrates (kbps), indexed by the 4-bit bitrate field.
const MPEG1_L3_BITRATE_KBPS = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 0];
// MPEG-2 / 2.5 Layer III bitrates (kbps). Index 0 is free-format; 15 is reserved.
const MPEG2_L3_BITRATE_KBPS = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160, 0];
const MPEG1_SAMPLE_RATES = [44100, 48000, 32000];
const MPEG2_SAMPLE_RATES = [22050, 24000, 16000];
const MPEG25_SAMPLE_RATES = [11025, 12000, 8000];

// Raw Grok TTS ends right on the last syllable and phones/Bluetooth drop the last tens of ms of an <audio> clip,
// so baked clips get a 120 ms end pad and this gives the live path the same.
export function padMp3Tail(buf, ms = 150) {
  if (!Buffer.isBuffer(buf) || buf.length < 4) return buf;

  let start = 0;
  if (buf[0] === 0x49 && buf[1] === 0x44 && buf[2] === 0x33 && buf.length >= 10) {
    const tagSize = ((buf[6] & 0x7f) << 21)
      | ((buf[7] & 0x7f) << 14)
      | ((buf[8] & 0x7f) << 7)
      | (buf[9] & 0x7f);
    // ID3v2.4 footer is 10 bytes and is not included in the synchsafe size.
    const footer = buf[3] >= 4 && (buf[5] & 0x10) ? 10 : 0;
    start = 10 + tagSize + footer;
    if (start > buf.length) return buf;
  }

  let sync = -1;
  for (let i = start; i + 3 < buf.length; i++) {
    if (buf[i] === 0xFF && (buf[i + 1] & 0xE0) === 0xE0) {
      sync = i;
      break;
    }
  }
  if (sync < 0) return buf;

  const b1 = buf[sync + 1];
  const b2 = buf[sync + 2];
  const version = (b1 >> 3) & 0x03; // 3 = MPEG-1, 2 = MPEG-2, 0 = MPEG-2.5, 1 = reserved
  const layer = (b1 >> 1) & 0x03;   // 1 = Layer III
  if (layer !== 0x01 || version === 0x01) return buf;

  const bitrateIndex = (b2 >> 4) & 0x0f;
  const sampleRateIndex = (b2 >> 2) & 0x03;
  if (bitrateIndex === 0 || bitrateIndex === 0x0f || sampleRateIndex === 0x03) return buf;

  const mpeg1 = version === 0x03;
  const bitrate = (mpeg1 ? MPEG1_L3_BITRATE_KBPS : MPEG2_L3_BITRATE_KBPS)[bitrateIndex] * 1000;
  const sr = (mpeg1 ? MPEG1_SAMPLE_RATES : version === 0x02 ? MPEG2_SAMPLE_RATES : MPEG25_SAMPLE_RATES)[sampleRateIndex];
  if (!bitrate || !sr) return buf;

  const frameLen = Math.floor((mpeg1 ? 144 : 72) * bitrate / sr);
  if (frameLen < 4) return buf;

  const spf = mpeg1 ? 1152 : 576;
  const frames = Math.ceil(ms / (spf * 1000 / sr));
  if (!Number.isFinite(frames) || frames <= 0) return buf;

  const header = Buffer.alloc(4);
  buf.copy(header, 0, sync, sync + 4);
  header[1] |= 0x01;
  header[2] &= ~0x02;

  const silence = Buffer.alloc(frameLen * frames);
  for (let n = 0; n < frames; n++) header.copy(silence, n * frameLen);
  return Buffer.concat([buf, silence]);
}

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
      output_format: MAX_OUTPUT_FORMAT,
      optimize_streaming_latency: 0,
    }),
  });
  if (!resp.ok) {
    const detail = await resp.text().catch(() => '');
    const err = new Error(`xAI TTS ${resp.status}: ${detail.slice(0, 200)}`);
    err.status = resp.status;
    throw err;
  }
  return padMp3Tail(Buffer.from(await resp.arrayBuffer()));
}
