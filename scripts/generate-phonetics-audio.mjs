#!/usr/bin/env node
/**
 * generate-phonetics-audio.mjs — Bake the phonetics drill's tone-FOILS via Grok
 * (xAI) TTS. The drill plays a real word OR its one deterministic tone-swapped
 * foil (a non-word, e.g. àiqíng → àiqīng) and asks which the learner heard; the
 * foil has no entry in the word manifest, so it's recorded here into
 * public/audio/phonetics/, keyed by the foil pinyin.
 *
 * ⚠ This feeds Grok the tone-marked PINYIN directly (e.g. "àiqīng"). Whether Grok
 * voices romanized pinyin faithfully is unproven — so START SMALL and listen:
 *
 *   XAI_API_KEY=xxx node scripts/generate-phonetics-audio.mjs --test 5
 *
 * Audition the 5 mp3s in public/audio/phonetics/. If they sound right, scale up
 * (drop --test, add --incremental). If Grok mangles pinyin, stop — we'll switch
 * the baker to feed hanzi that sound like each foil instead.
 *
 * Options:
 *   --test N       Bake only the first N foils (audition run)
 *   --incremental  Skip foils whose mp3 already exists
 *   --only p,q     Bake only these foil pinyins (comma-separated)
 *   --voice <id>   xAI voice id (default 33g9t0jl — Xia, native zh-CN female)
 *   --dry-run      List what would be baked without calling the API
 *
 * The foil for each word is DETERMINISTIC (makeMultiTonePairSeeded, seeded by the
 * word id), so it always matches exactly what the drill card shows and plays.
 */

import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs';
import { createHash } from 'crypto';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { makeMultiTonePairSeeded } from '../src/minimal/pinyinTone.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');

const XAI_TTS_URL = 'https://api.x.ai/v1/tts';
const API_KEY = process.env.XAI_API_KEY;
const NATIVE_VOICES = ['jpi39icg', 'd18jlf6v', '33g9t0jl'];
const DEFAULT_VOICE = '33g9t0jl';
const DELAY_MS = 350;

const args = process.argv.slice(2);
const hasFlag = (f) => args.includes(f);
const flagVal = (f) => { const i = args.indexOf(f); return i >= 0 ? args[i + 1] : null; };

const incremental = hasFlag('--incremental');
const dryRun = hasFlag('--dry-run');
const testN = flagVal('--test') ? parseInt(flagVal('--test'), 10) : null;
const only = (flagVal('--only') || '').split(',').map(s => s.trim()).filter(Boolean);
const voice = NATIVE_VOICES.includes(flagVal('--voice')) ? flagVal('--voice') : DEFAULT_VOICE;

const md5 = (text) => createHash('md5').update(text).digest('hex').slice(0, 12);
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

// Build the deduped foil work list from the vocabulary. One deterministic foil
// per eligible word; different words can map to the same foil pinyin, so key by
// the foil string (bake each distinct sound once).
function buildFoils() {
  const raw = JSON.parse(readFileSync(resolve(ROOT, 'src/hsk-vocabulary.json'), 'utf8'));
  const words = Array.isArray(raw) ? raw : (raw.words || Object.values(raw));
  const foils = new Map(); // foilPinyin -> true
  for (const w of words) {
    if (!w?.pinyin || !w?.id) continue;
    const pair = makeMultiTonePairSeeded(w.pinyin, w.id);
    if (pair?.wrong && pair.wrong !== pair.correct) foils.set(pair.wrong, true);
  }
  return [...foils.keys()];
}

async function main() {
  const outDir = resolve(ROOT, 'public/audio/phonetics');
  const manifestPath = resolve(ROOT, 'public/audio/phonetics-manifest.json');
  mkdirSync(outDir, { recursive: true });

  const manifest = existsSync(manifestPath)
    ? JSON.parse(readFileSync(manifestPath, 'utf8'))
    : { version: 1, foils: {} };
  manifest.foils = manifest.foils || {};

  let foils = buildFoils();
  if (only.length) foils = foils.filter(f => only.includes(f));
  if (testN != null) foils = foils.slice(0, testN);

  console.log(`${foils.length} foil${foils.length === 1 ? '' : 's'} to consider${testN != null ? ` (--test ${testN})` : ''}.`);
  if (!dryRun && !API_KEY) { console.error('XAI_API_KEY is required (or pass --dry-run). Aborting.'); process.exit(1); }

  let made = 0, skipped = 0, failed = 0;
  for (const foil of foils) {
    const rel = `phonetics/${md5(foil)}.mp3`;
    const outPath = resolve(ROOT, 'public/audio', rel);
    if (incremental && existsSync(outPath)) { manifest.foils[foil] = rel; skipped++; continue; }
    if (dryRun) { console.log(`would bake "${foil}" -> ${rel}`); continue; }
    try {
      const buf = await synthesize(foil);
      writeFileSync(outPath, buf);
      manifest.foils[foil] = rel;
      made++;
      console.log(`✓ "${foil}"  ${buf.length} bytes`);
      writeFileSync(manifestPath, JSON.stringify(manifest, null, 0), 'utf8'); // resumable
      await sleep(DELAY_MS);
    } catch (e) {
      failed++;
      console.error(`✗ "${foil}": ${e.message}`);
    }
  }

  if (!dryRun) {
    writeFileSync(manifestPath, JSON.stringify(manifest, null, 0), 'utf8');
    console.log(`\nDone. ${made} baked, ${skipped} skipped, ${failed} failed.`);
    console.log(`Manifest: ${Object.keys(manifest.foils).length} foils → ${manifestPath}`);
    if (testN != null) console.log('Audition public/audio/phonetics/ — if the pinyin sounds right, re-run without --test (add --incremental).');
  }
}

main().catch(e => { console.error(e); process.exit(1); });
