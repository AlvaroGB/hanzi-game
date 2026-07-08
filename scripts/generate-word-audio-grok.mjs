#!/usr/bin/env node
/**
 * generate-word-audio-grok.mjs — Incrementally pre-bake WORD + READING
 * pronunciation audio with Grok / xAI TTS (the go-forward provider).
 *
 * This is the incremental successor to generate-audio.mjs (ElevenLabs) for the
 * word/reading bank — the bank the runtime actually reads from the manifest via
 * src/minimal/audio.js `speak()` (the speaker icon on vocab cards). It NEVER
 * touches existing recordings: it loads src/hsk-vocabulary.json and the shared
 * READING_OVERRIDES, diffs against public/audio/manifest.json's `words` /
 * `readings` maps, and synthesizes ONLY entries missing from the manifest.
 * Existing ElevenLabs (or previously-baked Grok) clips are left byte-for-byte
 * as-is — their manifest keys are already present, so they are skipped.
 *
 * Storage + manifest format are identical to the ElevenLabs pipeline so that
 * ensure-audio.mjs's audit and the client lookup keep working unchanged:
 *   word:    public/audio/words/<md5(hanzi).slice(0,12)>.mp3
 *            manifest.words["<hanzi>"] = "words/<hash>.mp3"
 *   reading: public/audio/words/<md5(id).slice(0,12)>.mp3   (id e.g. "着_touch")
 *            manifest.readings["<id>"] = "words/<hash>.mp3"
 *
 * CRITICAL — multi-pronunciation collisions: reading entries flagged
 * `collision: true` in reading-overrides.mjs (着_touch → zháo, 重_again → chóng,
 * 少_young → shào, 地_de → de, 干_dry → gān, …) are synthesized from the PINYIN
 * `ttsText`, NOT the hanzi, so Grok produces the correct non-default reading
 * instead of the character's default pronunciation. Non-collision overrides (条
 * → tiáo, 血 → xiě, …) similarly route their `ttsText` for the word clip so a
 * newly-added word bakes with the right reading on the first pass.
 *
 * Voice: each entry is voiced with the SAME native zh-CN voice the client's
 * on-demand path uses (voiceForText in src/minimal/audio.js) — a stable hash of
 * the key text into the native trio (Jian / Hao / Xia). This gives the stored
 * bank per-word variety while keeping a word's voice stable across re-bakes, and
 * matches the sentence baker. The request shape (voice_id / language:'zh' /
 * clamped speed) mirrors api/_ai/tts.js exactly.
 *
 * Usage:
 *   XAI_API_KEY=xxx node scripts/generate-word-audio-grok.mjs             # bake all missing words + readings
 *   node scripts/generate-word-audio-grok.mjs --dry-run                   # report the diff, write nothing
 *   XAI_API_KEY=xxx node scripts/generate-word-audio-grok.mjs --words-only
 *   XAI_API_KEY=xxx node scripts/generate-word-audio-grok.mjs --readings-only
 *   XAI_API_KEY=xxx node scripts/generate-word-audio-grok.mjs --limit 50  # bake first N missing (smoke test)
 *   XAI_API_KEY=xxx node scripts/generate-word-audio-grok.mjs --fix "你好,着_touch"  # force re-bake specific hanzi/reading-ids
 *   XAI_API_KEY=xxx node scripts/generate-word-audio-grok.mjs --no-normalize        # skip the shared speech post-process
 *
 * Options:
 *   --dry-run       Report how many entries WOULD bake and print planned writes
 *                   (incl. collision entries showing pinyin ttsText). No API
 *                   calls, no file or manifest writes.
 *   --words-only    Only bake missing vocab words.
 *   --readings-only Only bake missing collision readings.
 *   --limit N       Bake at most N entries this run (resumable).
 *   --fix "a,b"     Re-synthesize these exact hanzi (words) or reading ids even
 *                   if already in the manifest (the only way to replace a clip).
 *   --no-normalize  Skip the shared speech post-process. By default words are
 *                   post-processed (denoise/normalize) to match the established
 *                   word pipeline. Requires ffmpeg; a missing ffmpeg only warns.
 *
 * Needs XAI_API_KEY (read from env or the repo .env).
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs';
import { createHash } from 'crypto';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { READING_OVERRIDES } from './reading-overrides.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');

// ── Grok / xAI TTS — request shape mirrors api/_ai/tts.js (synthesizeYun) ─────
const XAI_TTS_URL = 'https://api.x.ai/v1/tts';
const DEFAULT_VOICE = '33g9t0jl'; // Xia — native zh-CN female (mid-age); tts.js default
const DELAY_MS = 250;
const PERSIST_EVERY = 25;

// Voice allow-list — kept in sync with api/_ai/tts.js VOICES.
const VOICES = [
  'eve', 'ara', 'rex', 'sal', 'leo',          // multilingual (not used for pronunciation)
  'jpi39icg', 'd18jlf6v', '33g9t0jl',         // native zh-CN: Jian, Hao, Xia
];

// Native zh-CN trio for pronunciation — MUST match SENTENCE_VOICES / voiceForText
// in src/minimal/audio.js (and generate-sentence-audio-grok.mjs).
const NATIVE_VOICES = [
  'jpi39icg', // Jian — male, young
  'd18jlf6v', // Hao  — female, young
  '33g9t0jl', // Xia  — female, middle-aged
];

// Verbatim copy of voiceForText() in src/minimal/audio.js.
function voiceForText(text) {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) | 0;
  return NATIVE_VOICES[Math.abs(h) % NATIVE_VOICES.length];
}

// ── CLI args ──────────────────────────────────────────────────────────────────
const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const wordsOnly = args.includes('--words-only');
const readingsOnly = args.includes('--readings-only');
const noNormalize = args.includes('--no-normalize');
const flagVal = (f) => { const i = args.indexOf(f); return i >= 0 && args[i + 1] ? args[i + 1] : null; };
const limit = flagVal('--limit') ? parseInt(flagVal('--limit'), 10) : 0;
const fixList = flagVal('--fix')
  ? flagVal('--fix').split(',').map(s => s.trim()).filter(Boolean)
  : [];

// ── Helpers ────────────────────────────────────────────────────────────────────
const md5 = (text) => createHash('md5').update(text).digest('hex').slice(0, 12);
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

function apiKey() {
  if (process.env.XAI_API_KEY) return process.env.XAI_API_KEY;
  try {
    const env = readFileSync(resolve(ROOT, '.env'), 'utf-8');
    const m = env.match(/^\s*XAI_API_KEY\s*=\s*(.+?)\s*$/m);
    if (m) return m[1].replace(/^["']|["']$/g, '');
  } catch { /* no .env */ }
  return null;
}

// Grok synthesis — identical request body to api/_ai/tts.js synthesizeYun().
async function synth(text, voice, apiK, speed = 1.0) {
  const voiceId = VOICES.includes(voice) ? voice : DEFAULT_VOICE;
  const resp = await fetch(XAI_TTS_URL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiK}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      text: text.slice(0, 2000),
      voice_id: voiceId,
      language: 'zh',
      speed: Math.max(0.7, Math.min(1.5, speed)),
    }),
  });
  if (!resp.ok) {
    const body = await resp.text().catch(() => '');
    const err = new Error(`xAI TTS ${resp.status}: ${body.slice(0, 200)}`);
    err.status = resp.status;
    throw err;
  }
  return Buffer.from(await resp.arrayBuffer());
}

// Preserve EVERY top-level manifest key (version/words/cries/readings/sentences);
// only ever mutate `.words` / `.readings`. Written back with the same 2-space
// formatting the file uses so the git diff is pure additions.
function loadManifest(manifestPath) {
  if (!existsSync(manifestPath)) {
    return { version: 1, words: {}, cries: {}, readings: {}, sentences: {} };
  }
  const m = JSON.parse(readFileSync(manifestPath, 'utf-8'));
  if (!m.words) m.words = {};
  if (!m.readings) m.readings = {};
  return m;
}

function writeManifest(manifestPath, manifest) {
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), 'utf-8');
}

function loadVocabHanzi() {
  const vocab = JSON.parse(readFileSync(resolve(ROOT, 'src/hsk-vocabulary.json'), 'utf-8'));
  return [...new Set(vocab.map(v => v.hanzi))];
}

// Shared speech post-process (denoise/normalize) — same helper the word pipeline
// and the build audit apply. Loaded lazily so --dry-run / --no-normalize never
// needs ffmpeg or the module. A missing ffmpeg warns rather than aborting the run.
let _warnedFfmpeg = false;
async function normalizeFile(absPath) {
  try {
    const { postprocessSpeechFile } = await import('./audio-postprocess.mjs');
    postprocessSpeechFile(absPath);
  } catch (e) {
    if (!_warnedFfmpeg) {
      _warnedFfmpeg = true;
      console.warn(`  WARNING: post-process skipped (${e.message.slice(0, 80)}). Files are raw Grok mp3; run audio:reprocess later if needed.`);
    }
  }
}

// ── Main ────────────────────────────────────────────────────────────────────────
async function main() {
  const wordsDir = resolve(ROOT, 'public/audio/words');
  const manifestPath = resolve(ROOT, 'public/audio/manifest.json');

  const manifest = loadManifest(manifestPath);
  const fixSet = new Set(fixList);

  const plan = [];        // { kind, key, ttsText, voice, rel, abs, needsSynth, reason }
  let wordsMapped = 0, readingsMapped = 0;

  // ── Words ──────────────────────────────────────────────────────────────────
  if (!readingsOnly) {
    for (const hanzi of loadVocabHanzi()) {
      const inManifest = Object.prototype.hasOwnProperty.call(manifest.words, hanzi);
      const forced = fixSet.has(hanzi);
      if (inManifest && !forced) { wordsMapped++; continue; }
      const hash = md5(hanzi);
      const rel = `words/${hash}.mp3`;
      const abs = resolve(wordsDir, `${hash}.mp3`);
      // Apply a non-collision reading override's pinyin/ttsText so a new word
      // bakes with the correct reading on the first pass (matches --fix-readings).
      const ov = READING_OVERRIDES[hanzi];
      const ttsText = ov && ov.collision === false ? ov.ttsText : hanzi;
      const onDisk = existsSync(abs);
      plan.push({
        kind: 'word', key: hanzi, ttsText, voice: voiceForText(hanzi),
        rel, abs, needsSynth: forced || !onDisk,
        reason: forced ? 'fix' : (onDisk ? 'remap' : 'new'),
        hint: ttsText !== hanzi ? `pinyin:${ttsText}` : '',
      });
    }
  }

  // ── Collision readings (manifest.readings, synthesized from pinyin ttsText) ──
  if (!wordsOnly) {
    for (const [id, ov] of Object.entries(READING_OVERRIDES)) {
      if (!ov.collision) continue; // non-collision overrides live in manifest.words
      const inManifest = Object.prototype.hasOwnProperty.call(manifest.readings, id);
      const forced = fixSet.has(id);
      if (inManifest && !forced) { readingsMapped++; continue; }
      const hash = md5(id);
      const rel = `words/${hash}.mp3`;
      const abs = resolve(wordsDir, `${hash}.mp3`);
      const onDisk = existsSync(abs);
      plan.push({
        kind: 'reading', key: id, ttsText: ov.ttsText, voice: voiceForText(id),
        rel, abs, needsSynth: forced || !onDisk,
        reason: forced ? 'fix' : (onDisk ? 'remap' : 'new'),
        hint: `pinyin:${ov.ttsText}`,
      });
    }
  }

  // Warn about --fix targets that match neither a vocab word nor a reading id.
  const vocabSet = new Set(loadVocabHanzi());
  for (const t of fixList) {
    if (!vocabSet.has(t) && !READING_OVERRIDES[t]) {
      console.warn(`WARNING: --fix "${t}" is not a vocab hanzi or a reading id`);
    }
  }

  const toDo = limit > 0 ? plan.slice(0, limit) : plan;
  const wordCount = toDo.filter(p => p.kind === 'word').length;
  const readingCount = toDo.filter(p => p.kind === 'reading').length;

  console.log('\nGrok word/reading pre-bake (incremental)');
  console.log(`  vocab words already in manifest.words   : ${wordsMapped}`);
  console.log(`  collision readings in manifest.readings : ${readingsMapped}`);
  console.log(`  MISSING words to bake                   : ${plan.filter(p => p.kind === 'word').length}`);
  console.log(`  MISSING readings to bake                : ${plan.filter(p => p.kind === 'reading').length}`);
  if (limit > 0) console.log(`  --limit ${limit} → baking ${toDo.length} this run (${wordCount} words, ${readingCount} readings)`);
  console.log(`  voice                                   : native trio via voiceForText (Jian/Hao/Xia)`);
  console.log(`  mode                                    : ${dryRun ? 'DRY RUN (no writes)' : 'bake'}${noNormalize ? ' (no post-process)' : ' +post-process'}\n`);

  if (dryRun) {
    for (const p of toDo.slice(0, 40)) {
      const via = p.hint ? `  (${p.hint} → correct reading)` : '';
      console.log(`  would write ${p.rel}  [${p.voice}]  ${p.kind}:${p.reason}  ← "${p.key}"  tts="${p.ttsText}"${via}`);
    }
    if (toDo.length > 40) console.log(`  ... and ${toDo.length - 40} more`);
    console.log(`\nDry run: 0 files written. Would bake ${toDo.length} clip(s) (${wordCount} words, ${readingCount} readings).`);
    console.log(`manifest.words ${Object.keys(manifest.words).length} → ${Object.keys(manifest.words).length + toDo.filter(p => p.kind === 'word').length}, ` +
                `manifest.readings ${Object.keys(manifest.readings).length} → ${Object.keys(manifest.readings).length + toDo.filter(p => p.kind === 'reading').length}.`);
    return;
  }

  if (toDo.length === 0) {
    console.log('Nothing to bake — every word and collision reading is already in the manifest.');
    return;
  }

  const apiK = apiKey();
  if (!apiK) { console.error('XAI_API_KEY not set (env or .env).'); process.exit(1); }
  mkdirSync(wordsDir, { recursive: true });

  let made = 0, remapped = 0, failed = 0, totalBytes = 0;
  const start = Date.now();

  for (let i = 0; i < toDo.length; i++) {
    const p = toDo[i];
    try {
      if (p.needsSynth) {
        const buf = await synth(p.ttsText, p.voice, apiK);
        writeFileSync(p.abs, buf);
        if (!noNormalize) await normalizeFile(p.abs);
        totalBytes += buf.length;
        made++;
        const via = p.hint ? `  (${p.hint})` : '';
        console.log(`  ✓ ${made + remapped}/${toDo.length}  [${p.voice}]  ${p.rel}  ${p.kind}:"${p.key}" tts="${p.ttsText}"${via}  (${(buf.length / 1024).toFixed(1)}KB)`);
        await sleep(DELAY_MS);
      } else {
        remapped++;
        console.log(`  ↺ ${made + remapped}/${toDo.length}  remap existing  ${p.rel}  ${p.kind}:"${p.key}"`);
      }
      if (p.kind === 'word') manifest.words[p.key] = p.rel;
      else manifest.readings[p.key] = p.rel;
    } catch (err) {
      failed++;
      console.error(`  ✗ ${p.kind}:"${p.key}" — ${err.message}`);
      if (err.status === 429) {
        console.log('  Rate limited, waiting 30s...');
        await sleep(30000);
        try {
          const buf = await synth(p.ttsText, p.voice, apiK);
          writeFileSync(p.abs, buf);
          if (!noNormalize) await normalizeFile(p.abs);
          totalBytes += buf.length; made++; failed--;
          if (p.kind === 'word') manifest.words[p.key] = p.rel;
          else manifest.readings[p.key] = p.rel;
          console.log(`  ✓ retry ok: ${p.key}`);
        } catch (e2) {
          console.error(`  ✗ retry failed: ${e2.message}`);
        }
      }
    }
    if ((made + remapped) % PERSIST_EVERY === 0) writeManifest(manifestPath, manifest);
  }

  writeManifest(manifestPath, manifest);
  const elapsed = ((Date.now() - start) / 1000).toFixed(1);
  console.log(`\n${'─'.repeat(55)}`);
  console.log(`Done. baked ${made}, remapped ${remapped}, failed ${failed}, in ${elapsed}s`);
  console.log(`Total new audio: ${(totalBytes / 1024 / 1024).toFixed(2)} MB`);
  console.log(`manifest.words: ${Object.keys(manifest.words).length}, manifest.readings: ${Object.keys(manifest.readings).length}`);
  if (failed > 0) console.log('Re-run to retry failures (already-baked entries are skipped).');
}

main().catch(err => { console.error('Fatal:', err); process.exit(1); });
