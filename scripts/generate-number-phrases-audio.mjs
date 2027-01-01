#!/usr/bin/env node
/**
 * generate-number-phrases-audio.mjs — bake WHOLE Numbers & time phrases
 * (numbers 1–100, prices, times, dates) as single clips so they sound natural
 * instead of composed. Same xAI TTS call, voice (Xia) and silence-trim as
 * generate-number-pieces-audio.mjs; output is mono 24 kHz 32 kbps MP3.
 *
 * Idempotent/resumable: a clip that already exists is NEVER regenerated (no
 * --force on purpose). The manifest is rebuilt from the files on disk.
 * XAI_API_KEY is read from the environment and never printed.
 *
 *   XAI_API_KEY=… node scripts/generate-number-phrases-audio.mjs [--dry-run] [--tiers N] [--concurrency 4]
 *
 * Re-rolling a BAD clip (TTS is non-deterministic): name it explicitly.
 *   --only 八十三,二十一        only these phrases (must be in the inventory)
 *   --takes N --candidates DIR  write N candidate takes to DIR/<phrase>.<i>.mp3 (public/ untouched)
 *                               so the best one can be picked and copied over by hand
 *   --force                     with --only: overwrite the clip in public/ (single take)
 *   --suffix 。                 text sent to TTS = phrase + suffix (the file is still <phrase>.mp3);
 *                               a sentence-final 。 often removes the rising "question" ending
 * The spoken text is ALWAYS the hanzi phrase — never Arabic digits (guard:
 * src/minimal/numberTimeAudio.guard.test.js).
 * Output: public/audio/tts/<phrase>.mp3 + public/audio/tts/manifest.json
 */
import { existsSync, mkdirSync, writeFileSync, renameSync, rmSync } from 'fs';
import { spawnSync } from 'child_process';
import { dirname, resolve } from 'path';
import { fileURLToPath } from 'url';
import { numberPhraseTiers, NUMBER_PHRASE_VOICE, NUMBER_PHRASE_DIR } from '../src/constants/numberPhrases.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const API_KEY = process.env.XAI_API_KEY;
const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const num = (flag, def) => { const i = args.indexOf(flag); return i >= 0 ? Number(args[i + 1]) || def : def; };
const maxTiers = num('--tiers', 99);
const str = (flag) => { const i = args.indexOf(flag); return i >= 0 ? args[i + 1] : ''; };
const only = str('--only') ? str('--only').split(',').map((x) => x.trim()).filter(Boolean) : null;
const takes = num('--takes', 0);
const candDir = str('--candidates');
const suffix = str('--suffix');
const force = args.includes('--force');
const concurrency = Math.min(num('--concurrency', 4), 6);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const outDir = resolve(ROOT, 'public/audio', NUMBER_PHRASE_DIR);
const manifestPath = resolve(outDir, 'manifest.json');

async function synthesize(text) {
  for (let attempt = 0; attempt < 6; attempt++) {
    let status = 0;
    try {
      const resp = await fetch('https://api.x.ai/v1/tts', {
        method: 'POST',
        headers: { Authorization: `Bearer ${API_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, voice_id: NUMBER_PHRASE_VOICE, language: 'zh', speed: 1.0 }),
      });
      if (resp.ok) return Buffer.from(await resp.arrayBuffer());
      status = resp.status;
      if (status !== 429 && status < 500) throw new Error(`xAI TTS ${status}`);
    } catch (e) {
      if (status && status !== 429 && status < 500) throw e; // non-retryable
    }
    await sleep(Math.min(60_000, 2000 * 2 ** attempt) + Math.random() * 500);
  }
  throw new Error('xAI TTS: retries exhausted');
}

function trim(inPath, outPath) {
  const sr = 'silenceremove=start_periods=1:start_threshold=-42dB:start_silence=0.01';
  const af = `${sr},areverse,${sr},areverse,afade=t=in:d=0.003,areverse,afade=t=in:d=0.006,areverse`;
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', inPath, '-af', af, '-ac', '1', '-ar', '24000', '-b:a', '32k', '-f', 'mp3', outPath], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`ffmpeg: ${(r.stderr || '').slice(0, 200)}`);
}

function writeManifest(phrases) {
  const clips = {};
  for (const p of phrases) if (existsSync(resolve(outDir, `${p}.mp3`))) clips[p] = `${p}.mp3`;
  writeFileSync(manifestPath, JSON.stringify({ version: 1, voice: NUMBER_PHRASE_VOICE, dir: NUMBER_PHRASE_DIR, clips }), 'utf8');
  return Object.keys(clips).length;
}

async function main() {
  mkdirSync(outDir, { recursive: true });
  if (!dryRun && !API_KEY) { console.error('XAI_API_KEY required'); process.exit(1); }
  const tiers = numberPhraseTiers().slice(0, maxTiers);
  const all = [...new Set(tiers.flatMap((t) => t.phrases))];
  if (only) {
    const unknown = only.filter((p) => !all.includes(p));
    if (unknown.length) { console.error(`not in the phrase inventory: ${unknown.join(' ')}`); process.exit(1); }
    if (/[0-9]/.test(only.join(''))) { console.error('phrases must be hanzi, not Arabic digits'); process.exit(1); }
    if (takes && !candDir) { console.error('--takes needs --candidates DIR'); process.exit(1); }
    if (!takes && !force) { console.error('--only needs --takes N --candidates DIR, or --force'); process.exit(1); }
  }
  const todo = only ? only : all.filter((p) => !existsSync(resolve(outDir, `${p}.mp3`)));
  console.log(`${all.length} phrases, ${all.length - todo.length} already exist, ${todo.length} to generate`);
  if (dryRun) { console.log(todo.slice(0, 20).join(' ')); return; }
  let made = 0, failed = 0;
  const queue = [...todo];
  const worker = async () => {
    while (queue.length) {
      const text = queue.shift();
      const out = resolve(outDir, `${text}.mp3`);
      if (only && takes) {
        try {
          mkdirSync(candDir, { recursive: true });
          for (let i = 1; i <= takes; i++) {
            const rawC = resolve(candDir, `.${text}.${i}.raw`);
            writeFileSync(rawC, await synthesize(text + suffix));
            trim(rawC, resolve(candDir, `${text}.${i}.mp3`));
            rmSync(rawC, { force: true });
          }
          made++;
        } catch (e) { failed++; console.error(`✗ ${text}: ${e.message}`); }
        continue;
      }
      const raw = resolve(outDir, `.${text}.raw`);
      try {
        writeFileSync(raw, await synthesize(text + suffix));
        trim(raw, `${out}.tmp`);
        renameSync(`${out}.tmp`, out);
        made++;
        if (made % 50 === 0) { console.log(`… ${made}/${todo.length}`); writeManifest(all); }
      } catch (e) { failed++; console.error(`✗ ${text}: ${e.message}`); }
      finally { rmSync(raw, { force: true }); rmSync(`${out}.tmp`, { force: true }); }
      await sleep(200);
    }
  };
  await Promise.all(Array.from({ length: concurrency }, worker));
  const n = only && takes ? 0 : writeManifest(all);
  console.log(`Done. ${made} generated, ${failed} failed, ${n} in manifest.`);
}
main().catch((e) => { console.error(e); process.exit(1); });
