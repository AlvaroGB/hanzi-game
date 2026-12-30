// Shared quality rules for baked Tales clips (public/audio/tales/*.mp3).
//
// Two independent failure modes were behind "Tales audio sounds cut off":
//  1. Grok returned only a short burst of the line (16 clips, 0.24-0.6 s).
//  2. The bake silence-trimmed both ends, leaving ~4 ms after the last syllable;
//     phones / Bluetooth drop the last tens of ms of an <audio> clip, so the
//     final syllable is clipped. Clips now carry TALE_HEAD_PAD_MS / TALE_TAIL_PAD_MS
//     of true digital silence.
import { spawnSync } from 'child_process';
import { minSentenceDurationSec } from './sentence-audio-truncation.mjs';

export const TALE_HEAD_PAD_MS = 60;
export const TALE_TAIL_PAD_MS = 180;
// Pass thresholds sit below the pads to allow for MP3 frame granularity / decoder delay.
export const MIN_HEAD_SILENCE_MS = 40;
export const MIN_TAIL_SILENCE_MS = 150;
const SR = 24000;
const SILENCE_AMPLITUDE = 184; // ~ -45 dBFS of 16-bit

/** ffmpeg filter that fades the edges, then adds the head/tail pads (no trimming). */
export const PAD_FILTER = `adelay=${TALE_HEAD_PAD_MS}:all=1,apad=pad_dur=${TALE_TAIL_PAD_MS / 1000}`;

/** Measure { durSec, headMs, tailMs } of an MP3 by decoding it; null if unreadable. */
export function measureTaleClip(absPath) {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-i', absPath, '-f', 's16le', '-ac', '1', '-ar', String(SR), '-'],
    { maxBuffer: 1 << 28 });
  if (r.status !== 0 || !r.stdout?.length) return null;
  const b = r.stdout;
  const n = Math.floor(b.length / 2);
  const s = new Int16Array(b.buffer.slice(b.byteOffset, b.byteOffset + n * 2));
  let i = 0;
  while (i < n && Math.abs(s[i]) < SILENCE_AMPLITUDE) i++;
  let j = n - 1;
  while (j > 0 && Math.abs(s[j]) < SILENCE_AMPLITUDE) j--;
  return { durSec: n / SR, headMs: (i / SR) * 1000, tailMs: ((n - 1 - j) / SR) * 1000 };
}

/** Problems with a clip for `text`; empty array = good. */
export function taleClipProblems(absPath, text) {
  const m = measureTaleClip(absPath);
  if (!m) return ['unreadable'];
  const problems = [];
  const dur = m.durSec;
  const min = minSentenceDurationSec(text) + (TALE_HEAD_PAD_MS + TALE_TAIL_PAD_MS) / 1000;
  if (dur < min) problems.push(`truncated (${dur.toFixed(2)}s < ${min.toFixed(2)}s)`);
  if (m.headMs < MIN_HEAD_SILENCE_MS) problems.push(`head pad ${m.headMs.toFixed(0)}ms`);
  if (m.tailMs < MIN_TAIL_SILENCE_MS) problems.push(`tail pad ${m.tailMs.toFixed(0)}ms`);
  return problems;
}

/** Re-encode `inPath` -> `outPath` adding the pads without trimming speech. */
export function padTaleClip(inPath, outPath) {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', inPath, '-af', PAD_FILTER, '-ac', '1', '-ar', String(SR), '-b:a', '32k', '-f', 'mp3', outPath], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`ffmpeg: ${(r.stderr || '').slice(0, 200)}`);
}
