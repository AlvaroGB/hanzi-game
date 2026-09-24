#!/usr/bin/env node
/**
 * generate-sentence-audio-xai.mjs — Bake example sentences as Grok recordings.
 *
 * Native zh-CN only (Jian / Hao / Xia), same hash as runtime voiceForSentence.
 * Writes public/audio/sentences-grok/<md5>.mp3 and
 * public/audio/sentences-manifest.json. The minimal player reads that manifest
 * and does not play the legacy ElevenLabs files in public/audio/sentences/.
 *
 * Usage:
 *   node scripts/generate-sentence-audio-xai.mjs --hsk 1 --dry-run
 *   XAI_API_KEY=xxx node scripts/generate-sentence-audio-xai.mjs --hsk 1
 *   XAI_API_KEY=xxx node scripts/generate-sentence-audio-xai.mjs --all
 *   XAI_API_KEY=xxx node scripts/generate-sentence-audio-xai.mjs --only 我喝茶。
 *
 * Options:
 *   --hsk N       Only sentences whose headword is this HSK level
 *   --all         Every unique line in example-sentences.json
 *   --only a,b    Comma-separated zh lines to (re)generate
 *   --force       Overwrite an existing recording
 *   --limit N     Stop after N new files
 *   --dry-run     List work, no API calls
 */

import { createHash } from 'crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import { dirname, resolve } from 'path';
import { fileURLToPath } from 'url';
import { voiceForSentence } from '../src/utils/sentenceVoices.js';
import { postprocessSpeechFile } from './audio-postprocess.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');

const XAI_TTS_URL = 'https://api.x.ai/v1/tts';
const VOICE_NAMES = {
  jpi39icg: 'Jian',
  d18jlf6v: 'Hao',
  '33g9t0jl': 'Xia',
};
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
const hskArg = flagVal('--hsk');
const hskLevel = hskArg != null ? parseInt(hskArg, 10) : null;
const only = (flagVal('--only') || '').split(',').map((s) => s.trim()).filter(Boolean);
const limit = Number(flagVal('--limit') || 0) || 0;

function readKeyFrom(rel) {
  try {
    const env = readFileSync(resolve(ROOT, rel), 'utf8');
    const m = env.match(/^\s*XAI_API_KEY\s*=\s*(.+?)\s*$/m);
    return m ? m[1].trim().replace(/^["']|["']$/g, '') : '';
  } catch {
    return '';
  }
}

const API_KEY = process.env.XAI_API_KEY || readKeyFrom('.env.local') || readKeyFrom('.env');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const md5 = (s) => createHash('md5').update(s, 'utf8').digest('hex').slice(0, 12);

async function synthesize(text, voiceId) {
  const resp = await fetch(XAI_TTS_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      text: String(text).slice(0, 2000),
      voice_id: voiceId,
      language: 'zh',
      speed: 1,
      output_format: { codec: 'mp3', sample_rate: 48000, bit_rate: 192000 },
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

function loadJobs() {
  const sentMap = JSON.parse(readFileSync(resolve(ROOT, 'src/example-sentences.json'), 'utf8'));
  const vocab = JSON.parse(readFileSync(resolve(ROOT, 'src/hsk-vocabulary.json'), 'utf8'));
  const idToHsk = new Map(vocab.map((e) => [e.id, e.hsk]));
  const hanziToHsk = new Map();
  for (const e of vocab) {
    const cur = hanziToHsk.get(e.hanzi);
    if (cur == null || e.hsk < cur) hanziToHsk.set(e.hanzi, e.hsk);
  }
  const seen = new Set();
  const jobs = [];
  for (const [key, list] of Object.entries(sentMap)) {
    if (!Array.isArray(list)) continue;
    const hsk = idToHsk.get(key) ?? hanziToHsk.get(key) ?? null;
    for (const s of list) {
      if (!s?.zh || seen.has(s.zh)) continue;
      seen.add(s.zh);
      if (only.length && !only.includes(s.zh)) continue;
      if (hskLevel != null && hsk !== hskLevel) continue;
      jobs.push({ zh: s.zh, hsk });
    }
  }
  return jobs;
}

async function main() {
  if (!only.length && !Number.isFinite(hskLevel) && !allLevels) {
    console.error('Pass --all, --hsk N, and/or --only zh1,zh2');
    process.exit(1);
  }
  if (!dryRun && !API_KEY) {
    console.error('XAI_API_KEY is required (env, .env.local, or .env). Aborting.');
    process.exit(1);
  }

  const outDir = resolve(ROOT, 'public/audio/sentences-grok');
  const manifestPath = resolve(ROOT, 'public/audio/sentences-manifest.json');
  mkdirSync(outDir, { recursive: true });

  const manifest = existsSync(manifestPath)
    ? JSON.parse(readFileSync(manifestPath, 'utf8'))
    : { version: 1, provider: 'xai', lines: {} };
  manifest.provider = 'xai';
  manifest.lines = manifest.lines || {};

  const jobs = loadJobs();
  console.log(`Grok sentence recordings: ${jobs.length} unique lines`
    + ` (hsk=${allLevels ? 'all' : (hskLevel ?? 'any')} force=${force})`);

  let made = 0;
  let skipped = 0;
  let failed = 0;

  for (const job of jobs) {
    if (limit > 0 && made >= limit) {
      console.log(`--limit ${limit} reached; stopping.`);
      break;
    }
    const voiceId = voiceForSentence(job.zh);
    const hash = md5(`${voiceId}::${job.zh}`);
    const rel = `sentences-grok/${hash}.mp3`;
    const outPath = resolve(outDir, `${hash}.mp3`);

    if (!force && existsSync(outPath) && manifest.lines[job.zh] === rel) {
      skipped++;
      continue;
    }

    const name = VOICE_NAMES[voiceId] || voiceId;
    if (dryRun) {
      console.log(`would write hsk=${job.hsk ?? '—'} [${name}] ${job.zh} → ${rel}`);
      made++;
      continue;
    }

    try {
      const buf = await synthesizeWithRetry(job.zh, voiceId);
      writeFileSync(outPath, buf);
      try {
        await postprocessSpeechFile(outPath, { sampleRate: 48000, bitrate: '192k' });
      } catch (e) {
        console.warn(`  postprocess warn: ${e.message}`);
      }
      manifest.lines[job.zh] = rel;
      writeFileSync(manifestPath, JSON.stringify(manifest));
      made++;
      console.log(`✓ ${made} hsk=${job.hsk ?? '—'} [${name}] ${job.zh}  ${(buf.length / 1024).toFixed(1)}KB`);
      await sleep(DELAY_MS);
    } catch (e) {
      failed++;
      console.error(`✗ ${job.zh}: ${e.message}`);
    }
  }

  if (!dryRun) {
    writeFileSync(manifestPath, JSON.stringify(manifest));
    console.log(`\nDone. ${made} generated, ${skipped} skipped, ${failed} failed.`);
    console.log(`Manifest lines: ${Object.keys(manifest.lines).length}`);
  } else {
    console.log(`\nDry run: ${jobs.length} jobs listed.`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
