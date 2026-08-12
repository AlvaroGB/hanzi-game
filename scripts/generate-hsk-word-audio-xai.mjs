#!/usr/bin/env node
/**
 * generate-hsk-word-audio-xai.mjs — Re-record vocabulary word MP3s with Grok (xAI) TTS.
 *
 * Replaces legacy ElevenLabs word clips. Native zh-CN voices only (Jian / Hao / Xia).
 *
 * Usage:
 *   XAI_API_KEY=xxx node scripts/generate-hsk-word-audio-xai.mjs --hsk 1
 *   XAI_API_KEY=xxx node scripts/generate-hsk-word-audio-xai.mjs --hsk 1 --force
 *   XAI_API_KEY=xxx node scripts/generate-hsk-word-audio-xai.mjs --all --force
 *   XAI_API_KEY=xxx node scripts/generate-hsk-word-audio-xai.mjs --only 你好,学习 --force
 *   node scripts/generate-hsk-word-audio-xai.mjs --hsk 1 --dry-run
 *
 * Options:
 *   --hsk N          Only words at this HSK level
 *   --all            All HSK 1–3 unique hanzi (required unless --hsk / --only)
 *   --only a,b       Comma-separated hanzi to (re)generate
 *   --force          Overwrite existing mp3 + manifest entries
 *   --incremental    Skip files that already exist (default if neither force)
 *   --voice <id>     Fixed voice (default: rotate Jian/Hao/Xia)
 *   --limit N        Stop after N new generations
 *   --dry-run        List work without calling the API
 *   --speed N        TTS speed (default 0.95 — slightly slow for learners)
 */

import { createHash } from 'crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import { dirname, resolve } from 'path';
import { fileURLToPath } from 'url';
import { postprocessSpeechFile } from './audio-postprocess.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');

const XAI_TTS_URL = 'https://api.x.ai/v1/tts';
const API_KEY = process.env.XAI_API_KEY
  || (() => {
    try {
      const env = readFileSync(resolve(ROOT, '.env'), 'utf8');
      const m = env.match(/^\s*XAI_API_KEY\s*=\s*(.+?)\s*$/m);
      return m ? m[1].trim().replace(/^["']|["']$/g, '') : null;
    } catch { return null; }
  })();

// Native zh-CN — same allow-list as api/_ai/tts.js
const NATIVE_VOICES = [
  { id: 'jpi39icg', name: 'Jian' },
  { id: 'd18jlf6v', name: 'Hao' },
  { id: '33g9t0jl', name: 'Xia' },
];
const DELAY_MS = 280;
const RETRY_429_MS = 30_000;

const args = process.argv.slice(2);
const hasFlag = (f) => args.includes(f);
const flagVal = (f) => {
  const i = args.indexOf(f);
  return i >= 0 && args[i + 1] ? args[i + 1] : null;
};

const dryRun = hasFlag('--dry-run');
const force = hasFlag('--force');
const allLevels = hasFlag('--all');
const incremental = hasFlag('--incremental') || !force;
const hskArg = flagVal('--hsk');
const hskLevel = hskArg != null ? parseInt(hskArg, 10) : null;
const only = (flagVal('--only') || '').split(',').map((s) => s.trim()).filter(Boolean);
const limit = Number(flagVal('--limit') || 0) || 0;
const fixedVoice = flagVal('--voice');
const speed = Math.max(0.7, Math.min(1.5, Number(flagVal('--speed') || 0.95)));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const md5 = (s) => createHash('md5').update(s, 'utf8').digest('hex').slice(0, 12);

function voiceFor(hanzi, index) {
  if (fixedVoice && NATIVE_VOICES.some((v) => v.id === fixedVoice)) {
    return NATIVE_VOICES.find((v) => v.id === fixedVoice);
  }
  // Stable rotation by hash so re-runs keep the same voice per word unless --force
  // with a different fixed voice; also spreads voices across the batch.
  const h = [...hanzi].reduce((a, c) => a + c.charCodeAt(0), 0);
  return NATIVE_VOICES[(h + index) % NATIVE_VOICES.length];
}

async function synthesize(text, voiceId) {
  const resp = await fetch(XAI_TTS_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      text: String(text).slice(0, 200),
      voice_id: voiceId,
      language: 'zh',
      speed,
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

async function synthesizeWithRetry(text, voiceId, tries = 3) {
  let last;
  for (let i = 0; i < tries; i++) {
    try {
      return await synthesize(text, voiceId);
    } catch (e) {
      last = e;
      if (e.status === 429 && i < tries - 1) {
        console.warn(`  429 — waiting ${RETRY_429_MS / 1000}s (try ${i + 1}/${tries})…`);
        await sleep(RETRY_429_MS);
        continue;
      }
      throw e;
    }
  }
  throw last;
}

function loadVocab() {
  const raw = JSON.parse(readFileSync(resolve(ROOT, 'src/hsk-vocabulary.json'), 'utf8'));
  const list = Array.isArray(raw) ? raw : (raw.words || raw.vocab || []);
  return list.filter((w) => w && w.hanzi && w.hsk >= 1 && w.hsk <= 3);
}

async function main() {
  if (!only.length && !Number.isFinite(hskLevel) && !allLevels) {
    console.error('Pass --all, --hsk N, and/or --only hanzi1,hanzi2');
    process.exit(1);
  }
  if (!dryRun && !API_KEY) {
    console.error('XAI_API_KEY is required (env or .env). Aborting.');
    process.exit(1);
  }

  const outDir = resolve(ROOT, 'public/audio/words');
  const manifestPath = resolve(ROOT, 'public/audio/manifest.json');
  mkdirSync(outDir, { recursive: true });

  const manifest = existsSync(manifestPath)
    ? JSON.parse(readFileSync(manifestPath, 'utf8'))
    : { version: 1, words: {} };
  manifest.words = manifest.words || {};

  const vocab = loadVocab();
  const seenHanzi = new Set();
  const jobs = [];
  for (const w of vocab) {
    if (only.length && !only.includes(w.hanzi)) continue;
    if (hskLevel != null && w.hsk !== hskLevel) continue;
    if (seenHanzi.has(w.hanzi)) continue; // one clip per unique hanzi
    seenHanzi.add(w.hanzi);
    jobs.push({ hanzi: w.hanzi, hsk: w.hsk, pinyin: w.pinyin });
  }

  console.log(`HSK word re-record (xAI): ${jobs.length} unique hanzi`
    + ` (hsk=${allLevels ? '1–3' : (hskLevel ?? 'any')} only=${only.length || '—'} force=${force} speed=${speed})`);

  let made = 0;
  let skipped = 0;
  let failed = 0;

  for (let i = 0; i < jobs.length; i++) {
    if (limit > 0 && made >= limit) {
      console.log(`--limit ${limit} reached; stopping.`);
      break;
    }
    const job = jobs[i];
    const hash = md5(job.hanzi);
    const rel = `words/${hash}.mp3`;
    const outPath = resolve(outDir, `${hash}.mp3`);

    if (incremental && !force && existsSync(outPath) && manifest.words[job.hanzi]) {
      skipped++;
      continue;
    }

    const voice = voiceFor(job.hanzi, i);
    if (dryRun) {
      console.log(`would ${force ? 'overwrite' : 'write'} ${job.hanzi} (${job.pinyin}) → ${rel} [${voice.name}]`);
      continue;
    }

    try {
      const buf = await synthesizeWithRetry(job.hanzi, voice.id);
      writeFileSync(outPath, buf);
      try {
        await postprocessSpeechFile(outPath);
      } catch (e) {
        console.warn(`  postprocess warn ${job.hanzi}: ${e.message}`);
      }
      manifest.words[job.hanzi] = rel;
      // Persist after each clip so a long HSK1 run is resumable.
      writeFileSync(manifestPath, JSON.stringify(manifest, null, 0), 'utf8');
      made++;
      console.log(`✓ ${made} ${job.hanzi} (${job.pinyin}) → ${rel}  [${voice.name}]  ${(buf.length / 1024).toFixed(1)}KB`);
      await sleep(DELAY_MS);
    } catch (e) {
      failed++;
      console.error(`✗ ${job.hanzi}: ${e.message}`);
    }
  }

  if (!dryRun) {
    writeFileSync(manifestPath, JSON.stringify(manifest, null, 0), 'utf8');
    console.log(`\nDone. ${made} generated, ${skipped} skipped, ${failed} failed.`);
    console.log(`Manifest words: ${Object.keys(manifest.words).length} → ${manifestPath}`);
  } else {
    console.log(`\nDry run: ${jobs.length} jobs listed.`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
