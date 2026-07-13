#!/usr/bin/env node
/**
 * generate-syllable-audio.mjs — Bake one Grok (xAI) TTS recording per Tone-Gym
 * syllable AND per tone-pair word into public/audio/syllables/, and write
 * syllables-manifest.json.
 *
 * The Tone-Gym drill (src/minimal/ToneGym.jsx) is unanchored ear-training: the
 * learner hears a single syllable and picks it from pinyin options. Each
 * syllable's representative hanzi (SYLLABLES[id].hanzi) is what the voice says —
 * a real character voices far more reliably than bare pinyin — but the learner
 * only ever sees pinyin, so the exercise still trains the raw ear.
 *
 * The advanced tone-pair unit (TONE_PAIRS) drills two-syllable words for their
 * tone CONTOUR: the learner hears the whole word (TONE_PAIRS[].hanzi) and picks
 * the contour pair, not pinyin. Each word gets one recording, manifest key
 * `pair-<id>` (e.g. pair-nihao), file public/audio/syllables/pair-<id>.mp3.
 *
 * Usage (run where api.x.ai is reachable — NOT the sandbox, whose egress policy
 * blocks it):
 *   XAI_API_KEY=xxx node scripts/generate-syllable-audio.mjs [options]
 *
 * Options:
 *   --incremental    Skip syllables/pairs whose mp3 already exists
 *   --only a,b,c     Generate only these ids (comma-separated). Syllable ids are
 *                    bare (e.g. ma3); pair ids are namespaced (e.g. pair-nihao).
 *   --voice <id>     xAI voice id (default 33g9t0jl — Xia, native zh-CN female)
 *   --dry-run        List what would be generated without calling the API
 */

import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { SYLLABLES, TONE_PAIRS } from '../src/constants/toneDrills.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');

const XAI_TTS_URL = 'https://api.x.ai/v1/tts';
const API_KEY = process.env.XAI_API_KEY;
// Native zh-CN voices from api/_ai/tts.js — Jian, Hao, Xia. Default matches Yun.
const NATIVE_VOICES = ['jpi39icg', 'd18jlf6v', '33g9t0jl'];
const DEFAULT_VOICE = '33g9t0jl';
const DELAY_MS = 350; // be gentle on the API between calls

const args = process.argv.slice(2);
const hasFlag = (f) => args.includes(f);
const flagVal = (f) => { const i = args.indexOf(f); return i >= 0 ? args[i + 1] : null; };

const incremental = hasFlag('--incremental');
const dryRun = hasFlag('--dry-run');
const only = (flagVal('--only') || '').split(',').map(s => s.trim()).filter(Boolean);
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
    throw new Error(`xAI TTS ${resp.status}: ${detail.slice(0, 200)}`);
  }
  return Buffer.from(await resp.arrayBuffer());
}

async function main() {
  const outDir = resolve(ROOT, 'public/audio/syllables');
  const manifestPath = resolve(ROOT, 'public/audio/syllables-manifest.json');
  mkdirSync(outDir, { recursive: true });

  const manifest = existsSync(manifestPath)
    ? JSON.parse(readFileSync(manifestPath, 'utf-8'))
    : { version: 1, syllables: {} };
  manifest.syllables = manifest.syllables || {};

  let ids = Object.keys(SYLLABLES);
  if (only.length) ids = ids.filter(id => only.includes(id));

  if (!dryRun && !API_KEY) {
    console.error('XAI_API_KEY is required (or pass --dry-run). Aborting.');
    process.exit(1);
  }

  let made = 0, skipped = 0, failed = 0;
  for (const id of ids) {
    const { hanzi, pinyin } = SYLLABLES[id];
    const rel = `syllables/${id}.mp3`;
    const outPath = resolve(outDir, `${id}.mp3`);
    if (incremental && existsSync(outPath)) {
      manifest.syllables[id] = rel;
      skipped++;
      continue;
    }
    if (dryRun) {
      console.log(`would generate ${id} (${pinyin} ← ${hanzi}) → ${rel}`);
      continue;
    }
    try {
      const buf = await synthesize(hanzi);
      writeFileSync(outPath, buf);
      manifest.syllables[id] = rel;
      made++;
      console.log(`✓ ${id} (${pinyin} ← ${hanzi})  ${buf.length} bytes`);
      // Persist after each so a partial run is resumable with --incremental.
      writeFileSync(manifestPath, JSON.stringify(manifest, null, 0), 'utf-8');
      await sleep(DELAY_MS);
    } catch (e) {
      failed++;
      console.error(`✗ ${id} (${pinyin} ← ${hanzi}): ${e.message}`);
    }
  }

  // ── Tone-pair words ────────────────────────────────────────────────────────
  // One recording per TONE_PAIRS word, manifest key `pair-<id>`. Same voice,
  // conventions, and incremental/dry-run/only handling as the syllable loop.
  let pairs = TONE_PAIRS;
  if (only.length) pairs = pairs.filter(p => only.includes(`pair-${p.id}`));

  for (const p of pairs) {
    const key = `pair-${p.id}`;
    const { hanzi, pinyin } = p;
    const rel = `syllables/${key}.mp3`;
    const outPath = resolve(outDir, `${key}.mp3`);
    if (incremental && existsSync(outPath)) {
      manifest.syllables[key] = rel;
      skipped++;
      continue;
    }
    if (dryRun) {
      console.log(`would generate ${key} (${pinyin} ← ${hanzi}) → ${rel}`);
      continue;
    }
    try {
      const buf = await synthesize(hanzi);
      writeFileSync(outPath, buf);
      manifest.syllables[key] = rel;
      made++;
      console.log(`✓ ${key} (${pinyin} ← ${hanzi})  ${buf.length} bytes`);
      // Persist after each so a partial run is resumable with --incremental.
      writeFileSync(manifestPath, JSON.stringify(manifest, null, 0), 'utf-8');
      await sleep(DELAY_MS);
    } catch (e) {
      failed++;
      console.error(`✗ ${key} (${pinyin} ← ${hanzi}): ${e.message}`);
    }
  }

  if (!dryRun) {
    writeFileSync(manifestPath, JSON.stringify(manifest, null, 0), 'utf-8');
    console.log(`\nDone. ${made} generated, ${skipped} skipped, ${failed} failed.`);
    console.log(`Manifest: ${Object.keys(manifest.syllables).length} entries → ${manifestPath}`);
  }
}

main().catch(e => { console.error(e); process.exit(1); });
