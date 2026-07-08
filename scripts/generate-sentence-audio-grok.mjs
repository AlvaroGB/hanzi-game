#!/usr/bin/env node
/**
 * generate-sentence-audio-grok.mjs — Incrementally pre-bake example-sentence
 * audio with Grok / xAI TTS (the go-forward provider).
 *
 * This is the incremental successor to generate-sentence-audio.mjs (ElevenLabs).
 * It NEVER touches existing recordings: it loads src/example-sentences.json,
 * diffs the unique Chinese (`zh`) strings against public/audio/manifest.json's
 * `sentences` map, and synthesizes ONLY the sentences that are missing. Existing
 * ElevenLabs (or previously-baked Grok) clips are left byte-for-byte as-is —
 * their manifest keys are already present, so they are skipped.
 *
 * Storage + manifest format is identical to the ElevenLabs pipeline so that
 * ensure-audio.mjs's audit and the client manifest lookup keep working unchanged:
 *   file:     public/audio/sentences/<md5(zh).slice(0,12)>.mp3
 *   manifest: manifest.sentences["<zh>"] = "sentences/<hash>.mp3"
 *
 * Voice: each sentence is voiced with the SAME native zh-CN voice the client's
 * on-demand path would pick (voiceForText in src/minimal/audio.js) — a stable
 * hash of the text into the native trio (Jian / Hao / Xia). This gives the
 * stored bank per-sentence variety while guaranteeing a stored clip sounds
 * identical to what learners hear when the same sentence is synthesized live.
 * The request shape (voice_id / language:'zh' / clamped speed) mirrors
 * api/_ai/tts.js exactly, so Yun's on-demand voice and the baked voice match.
 *
 * Usage:
 *   XAI_API_KEY=xxx node scripts/generate-sentence-audio-grok.mjs            # bake all missing
 *   node scripts/generate-sentence-audio-grok.mjs --dry-run                  # report the diff, write nothing
 *   XAI_API_KEY=xxx node scripts/generate-sentence-audio-grok.mjs --limit 50 # bake only first N missing (smoke test)
 *   XAI_API_KEY=xxx node scripts/generate-sentence-audio-grok.mjs --fix "你好。,再见。"  # force re-bake specific zh
 *   XAI_API_KEY=xxx node scripts/generate-sentence-audio-grok.mjs --normalize            # + shared speech post-process
 *
 * Options:
 *   --dry-run     Report how many sentences WOULD be baked and print the planned
 *                 file/manifest writes. No API calls, no file or manifest writes.
 *   --limit N     Bake at most N sentences this run (resumable — re-run for more).
 *   --fix "a,b"   Re-synthesize these exact zh strings even if already in the
 *                 manifest (the only way to regenerate an existing clip).
 *   --normalize   Run the shared speech post-process (denoise/normalize, same as
 *                 the build pipeline) on each NEWLY baked file. Requires ffmpeg.
 *
 * Needs XAI_API_KEY (read from env or the repo .env).
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs';
import { createHash } from 'crypto';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');

// ── Grok / xAI TTS — request shape mirrors api/_ai/tts.js (synthesizeYun) ─────
const XAI_TTS_URL = 'https://api.x.ai/v1/tts';
const DEFAULT_VOICE = '33g9t0jl'; // Xia — native zh-CN female (mid-age); tts.js default
const DELAY_MS = 250;             // spacing between requests (matches tale script)
const PERSIST_EVERY = 25;         // flush manifest every N bakes so runs are resumable

// Voice allow-list — kept in sync with api/_ai/tts.js VOICES. A voice not in this
// set would fall back to DEFAULT_VOICE server-side, same as the runtime path.
const VOICES = [
  'eve', 'ara', 'rex', 'sal', 'leo',          // multilingual (not used for pronunciation)
  'jpi39icg', 'd18jlf6v', '33g9t0jl',         // native zh-CN: Jian, Hao, Xia
];

// Native zh-CN trio for sentence pronunciation — MUST match SENTENCE_VOICES /
// voiceForText in src/minimal/audio.js so a baked clip == the on-demand clip.
const SENTENCE_VOICES = [
  'jpi39icg', // Jian — male, young
  'd18jlf6v', // Hao  — female, young
  '33g9t0jl', // Xia  — female, middle-aged
];

// Verbatim copy of voiceForText() in src/minimal/audio.js (that browser module
// can't be imported here). If you change the client hash, change it here too.
function voiceForText(text) {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) | 0;
  return SENTENCE_VOICES[Math.abs(h) % SENTENCE_VOICES.length];
}

// ── CLI args ──────────────────────────────────────────────────────────────────
const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const normalize = args.includes('--normalize');
const flagVal = (f) => { const i = args.indexOf(f); return i >= 0 && args[i + 1] ? args[i + 1] : null; };
const limit = flagVal('--limit') ? parseInt(flagVal('--limit'), 10) : 0;
const fixList = flagVal('--fix')
  ? flagVal('--fix').split(',').map(s => s.trim()).filter(Boolean)
  : [];

// ── Helpers ────────────────────────────────────────────────────────────────────
const md5 = (text) => createHash('md5').update(text).digest('hex').slice(0, 12);
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

// XAI_API_KEY from env, else parse it out of the repo .env (same as tale script).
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

// Load the full manifest, preserving EVERY top-level key (version/words/cries/
// readings/sentences). We only ever mutate `.sentences`. Written back with the
// same 2-space formatting the file already uses so the git diff is pure additions.
function loadManifest(manifestPath) {
  if (!existsSync(manifestPath)) {
    return { version: 1, words: {}, cries: {}, readings: {}, sentences: {} };
  }
  const m = JSON.parse(readFileSync(manifestPath, 'utf-8'));
  if (!m.sentences) m.sentences = {};
  return m;
}

function writeManifest(manifestPath, manifest) {
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), 'utf-8');
}

// Collect unique zh strings from example-sentences.json, first-seen order.
function loadUniqueSentences() {
  const sentMap = JSON.parse(readFileSync(resolve(ROOT, 'src/example-sentences.json'), 'utf-8'));
  const seen = new Set();
  const out = [];
  for (const key of Object.keys(sentMap)) {
    const arr = sentMap[key];
    if (!Array.isArray(arr)) continue;
    for (const s of arr) {
      if (!s || !s.zh || seen.has(s.zh)) continue;
      seen.add(s.zh);
      out.push(s.zh);
    }
  }
  return out;
}

// Optional shared speech post-process (denoise/normalize) — same helper the
// build audit (ensure-audio.mjs) applies to sentence recordings. Loaded lazily
// so a --dry-run / no-normalize run never requires ffmpeg or the module.
async function normalizeFile(absPath) {
  const { postprocessSpeechFile } = await import('./audio-postprocess.mjs');
  postprocessSpeechFile(absPath);
}

// ── Main ────────────────────────────────────────────────────────────────────────
async function main() {
  const sentDir = resolve(ROOT, 'public/audio/sentences');
  const manifestPath = resolve(ROOT, 'public/audio/manifest.json');

  const manifest = loadManifest(manifestPath);
  const allSentences = loadUniqueSentences();
  const fixSet = new Set(fixList);

  // Plan: a sentence needs baking if it's missing from the manifest, OR it's
  // explicitly named in --fix (the only way to re-bake an existing clip).
  const plan = [];
  let alreadyMapped = 0;
  for (const zh of allSentences) {
    const inManifest = Object.prototype.hasOwnProperty.call(manifest.sentences, zh);
    const forced = fixSet.has(zh);
    if (inManifest && !forced) { alreadyMapped++; continue; }
    const hash = md5(zh);
    const rel = `sentences/${hash}.mp3`;
    const abs = resolve(sentDir, `${hash}.mp3`);
    // Resume: if the file already exists on disk but the manifest entry is
    // missing, just (re)map it rather than re-synthesizing (unless --fix).
    const onDisk = existsSync(abs);
    plan.push({
      zh, rel, abs,
      voice: voiceForText(zh),
      needsSynth: forced || !onDisk,
      reason: forced ? 'fix' : (onDisk ? 'remap' : 'new'),
    });
  }

  // Warn about any --fix targets that aren't real sentences.
  for (const zh of fixList) {
    if (!allSentences.includes(zh)) console.warn(`WARNING: --fix "${zh}" is not in example-sentences.json`);
  }

  const toDo = limit > 0 ? plan.slice(0, limit) : plan;
  const byReason = toDo.reduce((a, p) => ((a[p.reason] = (a[p.reason] || 0) + 1), a), {});

  console.log('\nGrok sentence pre-bake (incremental)');
  console.log(`  unique sentences in example-sentences.json : ${allSentences.length}`);
  console.log(`  already in manifest (skipped)              : ${alreadyMapped}`);
  console.log(`  MISSING / to bake                          : ${plan.length}`);
  if (limit > 0) console.log(`  --limit ${limit} → baking ${toDo.length} this run`);
  console.log(`  breakdown                                  : ${JSON.stringify(byReason)}`);
  console.log(`  voice                                      : native trio via voiceForText (Jian/Hao/Xia)`);
  console.log(`  mode                                       : ${dryRun ? 'DRY RUN (no writes)' : 'bake'}${normalize ? ' +normalize' : ''}\n`);

  if (dryRun) {
    for (const p of toDo.slice(0, 30)) {
      console.log(`  would write ${p.rel}  [${p.voice}]  (${p.reason})  ← "${p.zh}"`);
    }
    if (toDo.length > 30) console.log(`  ... and ${toDo.length - 30} more`);
    console.log(`\nDry run: 0 files written. Would bake ${toDo.length} clip(s) and add`);
    console.log(`${toDo.filter(p => p.reason !== 'fix').length} new manifest sentence entr(y/ies)`);
    console.log(`(manifest.sentences would grow ${Object.keys(manifest.sentences).length} → ${Object.keys(manifest.sentences).length + toDo.filter(p => p.reason === 'new' || p.reason === 'remap').length}).`);
    return;
  }

  if (toDo.length === 0) {
    console.log('Nothing to bake — every sentence is already in the manifest.');
    return;
  }

  const apiK = apiKey();
  if (!apiK) { console.error('XAI_API_KEY not set (env or .env).'); process.exit(1); }
  mkdirSync(sentDir, { recursive: true });

  let made = 0, remapped = 0, failed = 0, totalBytes = 0;
  const start = Date.now();

  for (let i = 0; i < toDo.length; i++) {
    const p = toDo[i];
    try {
      if (p.needsSynth) {
        const buf = await synth(p.zh, p.voice, apiK);
        writeFileSync(p.abs, buf);
        if (normalize) await normalizeFile(p.abs);
        totalBytes += buf.length;
        made++;
        console.log(`  ✓ ${made + remapped}/${toDo.length}  [${p.voice}]  ${p.rel}  (${(buf.length / 1024).toFixed(1)}KB)  ${p.zh}`);
        await sleep(DELAY_MS);
      } else {
        remapped++;
        console.log(`  ↺ ${made + remapped}/${toDo.length}  remap existing file  ${p.rel}  ${p.zh}`);
      }
      manifest.sentences[p.zh] = p.rel;
    } catch (err) {
      failed++;
      console.error(`  ✗ "${p.zh}" — ${err.message}`);
      if (err.status === 429) {
        console.log('  Rate limited, waiting 30s...');
        await sleep(30000);
        try {
          const buf = await synth(p.zh, p.voice, apiK);
          writeFileSync(p.abs, buf);
          if (normalize) await normalizeFile(p.abs);
          totalBytes += buf.length; made++; failed--;
          manifest.sentences[p.zh] = p.rel;
          console.log(`  ✓ retry ok: ${p.zh}`);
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
  console.log(`manifest.sentences now: ${Object.keys(manifest.sentences).length}`);
  if (failed > 0) console.log('Re-run to retry failures (already-baked sentences are skipped).');
}

main().catch(err => { console.error('Fatal:', err); process.exit(1); });
