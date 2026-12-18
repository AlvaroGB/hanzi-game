#!/usr/bin/env node
/**
 * generate-number-pieces-audio.mjs — bake the short clips the gapless number
 * composer (src/minimal/numberAudio.js) stitches together: digits, 十百千万两,
 * 一 sandhi variants, 点分半月号块毛岁度零下年星期 and the weekdays.
 *
 * One voice (Xia) for every piece so a composed utterance never changes speaker.
 * Each clip is silence-trimmed at both ends (ffmpeg) so concatenation is crisp.
 * Existing clips are NEVER regenerated (no --force on purpose).
 *
 *   XAI_API_KEY=… node scripts/generate-number-pieces-audio.mjs [--dry-run] [--limit N]
 * Output: public/audio/numbers/<id>.mp3 + public/audio/numbers-manifest.json
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync, rmSync } from 'fs';
import { spawnSync } from 'child_process';
import { dirname, resolve } from 'path';
import { fileURLToPath } from 'url';
import { NUMBER_PIECES, NUMBER_PIECE_VOICE } from '../src/constants/numberPieces.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const API_KEY = process.env.XAI_API_KEY;
const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const li = args.indexOf('--limit');
const limit = li >= 0 ? Number(args[li + 1]) || 0 : 0;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const outDir = resolve(ROOT, 'public/audio/numbers');
const manifestPath = resolve(ROOT, 'public/audio/numbers-manifest.json');

async function synthesize(text) {
  for (let i = 0; i < 3; i++) {
    const resp = await fetch('https://api.x.ai/v1/tts', {
      method: 'POST',
      headers: { Authorization: `Bearer ${API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, voice_id: NUMBER_PIECE_VOICE, language: 'zh', speed: 1.0 }),
    });
    if (resp.ok) return Buffer.from(await resp.arrayBuffer());
    if (resp.status === 429 && i < 2) { await sleep(30_000); continue; }
    throw new Error(`xAI TTS ${resp.status}`);
  }
}

// Trim leading + trailing silence, mono 44.1k, tiny fades so joins don't click.
function trim(inPath, outPath) {
  const sr = 'silenceremove=start_periods=1:start_threshold=-42dB:start_silence=0.01';
  const af = `${sr},areverse,${sr},areverse,afade=t=in:d=0.003,areverse,afade=t=in:d=0.006,areverse`;
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', inPath, '-af', af, '-ac', '1', '-ar', '44100', '-b:a', '64k', outPath], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`ffmpeg: ${(r.stderr || '').slice(0, 200)}`);
}

async function main() {
  mkdirSync(outDir, { recursive: true });
  const manifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : { version: 1, voice: NUMBER_PIECE_VOICE, pieces: {} };
  if (!dryRun && !API_KEY) { console.error('XAI_API_KEY required'); process.exit(1); }
  let made = 0, skipped = 0, failed = 0;
  for (const [id, text] of Object.entries(NUMBER_PIECES)) {
    const out = resolve(outDir, `${id}.mp3`);
    if (existsSync(out)) { manifest.pieces[id] = `numbers/${id}.mp3`; skipped++; continue; }
    if (dryRun) { console.log(`would generate ${id} ← ${text}`); continue; }
    if (limit && made >= limit) break;
    try {
      const raw = resolve(outDir, `.${id}.raw.mp3`);
      writeFileSync(raw, await synthesize(text));
      trim(raw, out + '.tmp.mp3');
      renameSync(out + '.tmp.mp3', out);
      rmSync(raw, { force: true });
      manifest.pieces[id] = `numbers/${id}.mp3`;
      made++;
      console.log(`✓ ${id} ← ${text}`);
      await sleep(300);
    } catch (e) { failed++; console.error(`✗ ${id}: ${e.message}`); }
  }
  if (!dryRun) writeFileSync(manifestPath, JSON.stringify(manifest), 'utf8');
  console.log(`Done. ${made} generated, ${skipped} skipped, ${failed} failed.`);
}
main().catch((e) => { console.error(e); process.exit(1); });
