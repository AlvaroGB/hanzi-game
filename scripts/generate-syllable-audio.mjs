#!/usr/bin/env node
/**
 * generate-syllable-audio.mjs — Bake Grok (xAI) TTS recordings for:
 *   1. Full legal Putonghua chart: every base × tones 1–4 (~411×4)
 *   2. Tone-Gym SYLLABLES (subset; prefer real hanzi when listed there)
 *   3. Tone-pair words (TONE_PAIRS → pair-<id>)
 *
 * Files land in public/audio/syllables/; keys in syllables-manifest.json.
 * Chart playback uses syllableAudioId (e.g. ma1, nv3, lve4).
 *
 * Usage (needs network to api.x.ai):
 *   XAI_API_KEY=xxx node scripts/generate-syllable-audio.mjs [options]
 *
 * Options:
 *   --incremental    Skip ids whose mp3 already exists (resumable)
 *   --only a,b,c     Generate only these ids
 *   --gym-only       Only Tone-Gym SYLLABLES + pairs (legacy small set)
 *   --chart-only     Only legal chart bases × tones (no pairs)
 *   --voice <id>     xAI voice id (default 33g9t0jl — Xia)
 *   --dry-run        List what would be generated
 *   --limit N        Stop after N new generations (useful smoke tests)
 */

import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { SYLLABLES, TONE_PAIRS } from '../src/constants/toneDrills.js';
import { legalSyllableBakeList } from '../src/constants/pinyinSyllables.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');

const XAI_TTS_URL = 'https://api.x.ai/v1/tts';
const API_KEY = process.env.XAI_API_KEY;
// Native zh-CN voices from api/_ai/tts.js — Jian, Hao, Xia. Default matches Yun.
const NATIVE_VOICES = ['jpi39icg', 'd18jlf6v', '33g9t0jl'];
const DEFAULT_VOICE = '33g9t0jl';
const DELAY_MS = 350; // be gentle on the API between calls
const RETRY_429_MS = 30_000;

const args = process.argv.slice(2);
const hasFlag = (f) => args.includes(f);
const flagVal = (f) => { const i = args.indexOf(f); return i >= 0 ? args[i + 1] : null; };

const incremental = hasFlag('--incremental');
const dryRun = hasFlag('--dry-run');
const gymOnly = hasFlag('--gym-only');
const chartOnly = hasFlag('--chart-only');
const only = (flagVal('--only') || '').split(',').map(s => s.trim()).filter(Boolean);
const limit = Number(flagVal('--limit') || 0) || 0;
const voice = NATIVE_VOICES.includes(flagVal('--voice')) ? flagVal('--voice') : DEFAULT_VOICE;

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

async function synthesize(text) {
  const resp = await fetch(XAI_TTS_URL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, voice_id: voice, language: 'zh', speed: 1.0 }),
  });
  if (!resp.ok) {
    const detail = await resp.text().catch(() => '');
    const err = new Error(`xAI TTS ${resp.status}: ${detail.slice(0, 200)}`);
    err.status = resp.status;
    throw err;
  }
  return Buffer.from(await resp.arrayBuffer());
}

async function synthesizeWithRetry(text, tries = 3) {
  let last;
  for (let i = 0; i < tries; i++) {
    try {
      return await synthesize(text);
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

/**
 * Build work list: { id, text, pinyin, label }
 * Prefer Tone-Gym hanzi when available; else tone-marked pinyin for chart cells.
 */
function buildJobs() {
  const jobs = [];
  const seen = new Set();

  const push = (id, text, pinyin, label) => {
    if (!id || seen.has(id)) return;
    if (only.length && !only.includes(id)) return;
    seen.add(id);
    // Prefer real hanzi for TTS text. Bare pinyin (e.g. "bāo") often drops the
    // initial stop in Grok TTS → "āo", which breaks b–p contrasts in Tone Gym.
    // Chart rows pull hanzi from SYLLABLES when present (see legalSyllableBakeList).
    jobs.push({ id, text, pinyin, label: label || `${pinyin} ← ${text}` });
  };

  if (!chartOnly) {
    for (const [id, s] of Object.entries(SYLLABLES)) {
      push(id, s.hanzi, s.pinyin, `${s.pinyin} ← ${s.hanzi}`);
    }
  }

  if (!gymOnly) {
    for (const row of legalSyllableBakeList(SYLLABLES)) {
      // Prefer real character for TTS; pinyin fallback for unlisted bases.
      push(row.id, row.hanzi, row.pinyin, `${row.pinyin} ← ${row.hanzi}`);
    }
  }

  if (!chartOnly) {
    for (const p of TONE_PAIRS) {
      const id = `pair-${p.id}`;
      push(id, p.hanzi, p.pinyin, `${p.pinyin} ← ${p.hanzi}`);
    }
  }

  return jobs;
}

async function main() {
  const outDir = resolve(ROOT, 'public/audio/syllables');
  const manifestPath = resolve(ROOT, 'public/audio/syllables-manifest.json');
  mkdirSync(outDir, { recursive: true });

  const manifest = existsSync(manifestPath)
    ? JSON.parse(readFileSync(manifestPath, 'utf-8'))
    : { version: 1, syllables: {} };
  manifest.syllables = manifest.syllables || {};

  if (!dryRun && !API_KEY) {
    console.error('XAI_API_KEY is required (or pass --dry-run). Aborting.');
    process.exit(1);
  }

  const jobs = buildJobs();
  console.log(`Jobs: ${jobs.length} (gym-only=${gymOnly} chart-only=${chartOnly} only=${only.length || 'all'})`);

  let made = 0, skipped = 0, failed = 0;
  for (const job of jobs) {
    if (limit > 0 && made >= limit) {
      console.log(`--limit ${limit} reached; stopping new generations.`);
      break;
    }
    const { id, text, pinyin, label } = job;
    const rel = `syllables/${id}.mp3`;
    const outPath = resolve(outDir, `${id}.mp3`);
    if (incremental && existsSync(outPath)) {
      manifest.syllables[id] = rel;
      skipped++;
      continue;
    }
    if (dryRun) {
      console.log(`would generate ${id} (${label}) → ${rel}`);
      continue;
    }
    try {
      const buf = await synthesizeWithRetry(text);
      writeFileSync(outPath, buf);
      manifest.syllables[id] = rel;
      made++;
      console.log(`✓ ${id} (${label})  ${buf.length} bytes`);
      // Persist after each so a partial run is resumable with --incremental.
      writeFileSync(manifestPath, JSON.stringify(manifest, null, 0), 'utf-8');
      await sleep(DELAY_MS);
    } catch (e) {
      failed++;
      console.error(`✗ ${id} (${label}): ${e.message}`);
    }
  }

  if (!dryRun) {
    writeFileSync(manifestPath, JSON.stringify(manifest, null, 0), 'utf-8');
    console.log(`\nDone. ${made} generated, ${skipped} skipped, ${failed} failed.`);
    console.log(`Manifest: ${Object.keys(manifest.syllables).length} entries → ${manifestPath}`);
  } else {
    console.log(`\nDry-run complete. ${jobs.length} jobs listed.`);
  }
}

main().catch(e => { console.error(e); process.exit(1); });
