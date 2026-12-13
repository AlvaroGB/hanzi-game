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

// Live clips get a ~250 ms lead-in (phones/Bluetooth drop the first 100–300 ms
// while the output route wakes; raw Grok clips start with only ~60–150 ms of
// silence) and the 150 ms tail pad.
// First Layer III frame after an optional ID3v2 tag, or null if buf isn't a
// parseable MP3. `header` is a copy with the protection bit set (no CRC) and
// the padding bit cleared — the silent-frame header both pads reuse.
function parseFirstMp3Frame(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 4) return null;

  let start = 0;
  if (buf[0] === 0x49 && buf[1] === 0x44 && buf[2] === 0x33 && buf.length >= 10) {
    const tagSize = ((buf[6] & 0x7f) << 21)
      | ((buf[7] & 0x7f) << 14)
      | ((buf[8] & 0x7f) << 7)
      | (buf[9] & 0x7f);
    // ID3v2.4 footer is 10 bytes and is not included in the synchsafe size.
    const footer = buf[3] >= 4 && (buf[5] & 0x10) ? 10 : 0;
    start = 10 + tagSize + footer;
    if (start > buf.length) return null;
  }

  let sync = -1;
  for (let i = start; i + 3 < buf.length; i++) {
    if (buf[i] === 0xFF && (buf[i + 1] & 0xE0) === 0xE0) {
      sync = i;
      break;
    }
  }
  if (sync < 0) return null;

  const b1 = buf[sync + 1];
  const b2 = buf[sync + 2];
  const version = (b1 >> 3) & 0x03; // 3 = MPEG-1, 2 = MPEG-2, 0 = MPEG-2.5, 1 = reserved
  const layer = (b1 >> 1) & 0x03;   // 1 = Layer III
  if (layer !== 0x01 || version === 0x01) return null;

  const bitrateIndex = (b2 >> 4) & 0x0f;
  const sampleRateIndex = (b2 >> 2) & 0x03;
  if (bitrateIndex === 0 || bitrateIndex === 0x0f || sampleRateIndex === 0x03) return null;

  const mpeg1 = version === 0x03;
  const bitrate = (mpeg1 ? MPEG1_L3_BITRATE_KBPS : MPEG2_L3_BITRATE_KBPS)[bitrateIndex] * 1000;
  const sr = (mpeg1 ? MPEG1_SAMPLE_RATES : version === 0x02 ? MPEG2_SAMPLE_RATES : MPEG25_SAMPLE_RATES)[sampleRateIndex];
  if (!bitrate || !sr) return null;

  const frameLen = Math.floor((mpeg1 ? 144 : 72) * bitrate / sr);
  if (frameLen < 4) return null;

  const spf = mpeg1 ? 1152 : 576;
  const header = Buffer.alloc(4);
  buf.copy(header, 0, sync, sync + 4);
  header[1] |= 0x01; // protection bit set = no CRC
  header[2] &= ~0x02; // padding bit cleared

  return { start, sync, frameLen, spf, sr, header };
}

function silentFrames(header, frameLen, count) {
  const silence = Buffer.alloc(frameLen * count);
  for (let n = 0; n < count; n++) header.copy(silence, n * frameLen);
  return silence;
}

export function padMp3Tail(buf, ms = 150) {
  const parsed = parseFirstMp3Frame(buf);
  if (!parsed) return buf;
  const { frameLen, spf, sr, header } = parsed;
  const frames = Math.ceil(ms / (spf * 1000 / sr));
  if (!Number.isFinite(frames) || frames <= 0) return buf;
  return Buffer.concat([buf, silentFrames(header, frameLen, frames)]);
}

export function padMp3Head(buf, ms = 250) {
  const parsed = parseFirstMp3Frame(buf);
  if (!parsed) return buf;
  const { start, sync, frameLen, spf, sr, header } = parsed;
  const frames = Math.ceil(ms / (spf * 1000 / sr));
  if (!Number.isFinite(frames) || frames <= 0) return buf;
  const silence = silentFrames(header, frameLen, frames);
  // [ID3 tag bytes][silence][original from the first frame sync].
  return Buffer.concat([buf.subarray(0, start), silence, buf.subarray(sync)]);
}

// Seconds of audio in a CBR MP3 buffer (Grok returns constant bit rate), or null.
export function mp3DurationSec(buf) {
  const parsed = parseFirstMp3Frame(buf);
  if (!parsed) return null;
  const frames = (buf.length - parsed.sync) / parsed.frameLen;
  return (frames * parsed.spf) / parsed.sr;
}

// Grok occasionally returns only the first syllable or two of a sentence
// ("小狗喜欢闻地上的东西。" came back as just "xiǎo"). Natural Mandarin runs
// ~0.2–0.25 s per character; anything under 0.12 s/char (scaled by speed) is
// cut off. Short lines (< 4 hanzi) are never judged.
export function looksTruncated(buf, text, speed = 1) {
  const n = (String(text || '').match(/[\u3400-\u9fff]/g) || []).length;
  if (n < 4) return false;
  const sec = mp3DurationSec(buf);
  if (sec == null) return false;
  return sec < (n * 0.12) / Math.max(0.7, speed);
}

const TTS_ATTEMPTS = 3;

// Retries a truncated synthesis; returns the longest clip. If every attempt
// came back cut, the result carries `truncated = true` so the caller can tell
// the client not to keep it.
export async function synthesizeYun(text, speed = 1.0, voice = DEFAULT_VOICE) {
  let best = null;
  for (let i = 0; i < TTS_ATTEMPTS; i++) {
    const buf = await synthesizeOnce(text, speed, voice);
    if (!looksTruncated(buf, text, speed)) return padMp3Head(padMp3Tail(buf), 250);
    if (!best || buf.length > best.length) best = buf;
  }
  const out = padMp3Head(padMp3Tail(best), 250);
  out.truncated = true;
  return out;
}

async function synthesizeOnce(text, speed, voice) {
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
  return Buffer.from(await resp.arrayBuffer());
}
