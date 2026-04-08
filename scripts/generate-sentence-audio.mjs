#!/usr/bin/env node
/**
 * generate-sentence-audio.mjs — Generate ElevenLabs TTS audio for HSK example sentences.
 *
 * Uses eleven_multilingual_v2 with rotating native Mandarin voices for variety.
 *
 * Usage:
 *   ELEVENLABS_API_KEY=xxx node scripts/generate-sentence-audio.mjs [options]
 *
 * Options:
 *   --hsk N        Only generate sentences for HSK level N (default: 1)
 *   --all          Generate for all HSK levels
 *   --dry-run      Show what would be generated without calling the API
 *   --test N       Generate only the first N sentences (for testing)
 *   --force        Regenerate even if the file already exists
 */

import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs';
import { createHash } from 'crypto';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');

// ── Config ──────────────────────────────────────────────────────────────────
const API_BASE = 'https://api.elevenlabs.io';
const API_KEY = process.env.ELEVENLABS_API_KEY;
const MODEL_ID = 'eleven_multilingual_v2';
const OUTPUT_FORMAT = 'mp3_44100_128';
const DELAY_MS = 400; // ms between requests to stay under rate limits

// ── Voice pool — verified native Mandarin (language: zh) ───────────────────
// Rotated per-sentence for speaker variety
const MANDARIN_VOICES = [
  { id: 'ByhETIclHirOlWnWKhHc', name: 'ShanShan',   desc: 'Beijing female, young, energetic' },
  { id: 'MI36FIkp9wRP7cpWKPTl', name: 'Evan Zhao',  desc: 'Beijing male, young, warm/gentle' },
  { id: '5qr5FEpvZGzmVOPBS55W', name: 'Zi Yue',     desc: 'Standard female, young, calm' },
];

// Voice settings for eleven_multilingual_v2 (natural sentence delivery)
const VOICE_SETTINGS = {
  stability: 0.65,
  similarity_boost: 0.80,
  style: 0.20,
  use_speaker_boost: true,
  speed: 0.90,
};

// ── CLI args ────────────────────────────────────────────────────────────────
const args = process.argv.slice(2);
const dryRun  = args.includes('--dry-run');
const force   = args.includes('--force');
const allHsk  = args.includes('--all');
const flagVal = (f) => { const i = args.indexOf(f); return i >= 0 && args[i + 1] ? args[i + 1] : null; };
const hskLevel  = allHsk ? 0 : parseInt(flagVal('--hsk') ?? '1', 10);
const testLimit = flagVal('--test') ? parseInt(flagVal('--test'), 10) : 0;

if (!API_KEY && !dryRun) {
  console.error('Error: ELEVENLABS_API_KEY environment variable is required.');
  process.exit(1);
}

// ── Helpers ─────────────────────────────────────────────────────────────────
const md5 = (text) => createHash('md5').update(text).digest('hex').slice(0, 12);
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

async function generateAudio(text, voiceId, outputPath) {
  const resp = await fetch(
    `${API_BASE}/v1/text-to-speech/${voiceId}?output_format=${OUTPUT_FORMAT}`,
    {
      method: 'POST',
      headers: {
        'xi-api-key': API_KEY,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        text,
        model_id: MODEL_ID,
        voice_settings: VOICE_SETTINGS,
      }),
    }
  );
  if (!resp.ok) {
    const body = await resp.text().catch(() => '');
    throw new Error(`API ${resp.status}: ${body.slice(0, 300)}`);
  }
  const buffer = Buffer.from(await resp.arrayBuffer());
  writeFileSync(outputPath, buffer);
  return buffer.length;
}

function loadManifest(manifestPath) {
  const empty = { version: 1, words: {}, readings: {}, sentences: {} };
  if (!existsSync(manifestPath)) return empty;
  try {
    const existing = JSON.parse(readFileSync(manifestPath, 'utf-8'));
    return {
      version: 1,
      words:    existing.words    || {},
      readings: existing.readings || {},
      sentences: existing.sentences || {},
    };
  } catch (_) { return empty; }
}

// ── Load sentences ───────────────────────────────────────────────────────────
function loadSentences() {
  const vocab = JSON.parse(readFileSync(resolve(ROOT, 'src/hsk-vocabulary.json'), 'utf-8'));
  const sentMap = JSON.parse(readFileSync(resolve(ROOT, 'src/example-sentences.json'), 'utf-8'));

  const targetWords = hskLevel > 0
    ? vocab.filter(v => v.hsk === hskLevel).map(v => v.hanzi)
    : vocab.map(v => v.hanzi);

  const seen = new Set();
  const result = [];
  for (const hanzi of targetWords) {
    const sents = sentMap[hanzi];
    if (!sents) continue;
    for (const s of sents) {
      if (!seen.has(s.zh)) {
        seen.add(s.zh);
        result.push(s);
      }
    }
  }
  return result;
}

// ── Main ─────────────────────────────────────────────────────────────────────
async function main() {
  const sentences = loadSentences();
  const hskLabel  = hskLevel > 0 ? `HSK ${hskLevel}` : 'all HSK levels';
  console.log(`\nSentences for ${hskLabel}: ${sentences.length} unique`);
  console.log(`Model: ${MODEL_ID}`);
  console.log(`Voices (rotating): ${MANDARIN_VOICES.map(v => v.name).join(', ')}`);
  console.log(`Mode: ${force ? 'force' : 'incremental'}${dryRun ? ' (dry run)' : ''}${testLimit ? ` (test: first ${testLimit})` : ''}\n`);

  const sentDir      = resolve(ROOT, 'public/audio/sentences');
  const manifestPath = resolve(ROOT, 'public/audio/manifest.json');
  mkdirSync(sentDir, { recursive: true });

  const manifest = loadManifest(manifestPath);

  // Plan work items
  const items = [];
  for (let i = 0; i < sentences.length; i++) {
    const text    = sentences[i].zh;
    const hash    = md5(text);
    const relPath = `sentences/${hash}.mp3`;
    const absPath = resolve(ROOT, 'public/audio', relPath);
    manifest.sentences[text] = relPath;

    if (!force && existsSync(absPath)) continue;
    const voice = MANDARIN_VOICES[i % MANDARIN_VOICES.length];
    items.push({ text, relPath, absPath, voice });
  }

  const skipped = sentences.length - items.length;
  if (skipped > 0) console.log(`Skipping ${skipped} already-generated files\n`);

  const toGenerate = testLimit > 0 ? items.slice(0, testLimit) : items;

  if (toGenerate.length === 0) {
    console.log('Nothing to generate — all files exist. Use --force to regenerate.');
    writeFileSync(manifestPath, JSON.stringify(manifest, null, 0), 'utf-8');
    return;
  }

  if (dryRun) {
    console.log(`Would generate ${toGenerate.length} files:`);
    for (const item of toGenerate.slice(0, 20)) {
      console.log(`  ${item.relPath}  ← "${item.text}"  [${item.voice.name}]`);
    }
    if (toGenerate.length > 20) console.log(`  ... and ${toGenerate.length - 20} more`);
    writeFileSync(manifestPath, JSON.stringify(manifest, null, 0), 'utf-8');
    console.log(`\nManifest updated: ${Object.keys(manifest.sentences).length} sentences mapped`);
    return;
  }

  let done = 0, errors = 0, totalBytes = 0;
  const startTime = Date.now();

  for (const item of toGenerate) {
    try {
      const bytes = await generateAudio(item.text, item.voice.id, item.absPath);
      totalBytes += bytes;
      done++;
      const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
      const eta = done < toGenerate.length
        ? ((Date.now() - startTime) / done * (toGenerate.length - done) / 1000 / 60).toFixed(1)
        : '0';
      console.log(`✓ ${done}/${toGenerate.length}  [${item.voice.name}]  "${item.text}"  →  ${item.relPath}  (${(bytes / 1024).toFixed(1)}KB)  [${elapsed}s ETA ${eta}m]`);
    } catch (err) {
      errors++;
      console.error(`✗ ${done + errors}/${toGenerate.length}  "${item.text}"  —  ${err.message}`);

      if (err.message.includes('quota_exceeded')) {
        console.error('\n⚠ Quota exceeded — stopping. Re-run to resume (already-generated files will be skipped).');
        break;
      }
      if (err.message.includes('429')) {
        console.log('  Rate limited, waiting 30s...');
        await sleep(30000);
        try {
          const bytes = await generateAudio(item.text, item.voice.id, item.absPath);
          totalBytes += bytes;
          done++; errors--;
          console.log(`  ✓ Retry succeeded: "${item.text}"`);
        } catch (e2) {
          console.error(`  ✗ Retry failed: ${e2.message}`);
        }
      }
    }

    // Persist manifest after each file so partial runs are resumable
    if (done % 10 === 0) {
      writeFileSync(manifestPath, JSON.stringify(manifest, null, 0), 'utf-8');
    }

    await sleep(DELAY_MS);
  }

  // Final manifest write
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 0), 'utf-8');

  const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
  console.log(`\n${'─'.repeat(55)}`);
  console.log(`Done! ${done} generated, ${errors} errors, in ${elapsed}s`);
  console.log(`Total size: ${(totalBytes / 1024 / 1024).toFixed(2)} MB`);
  console.log(`Manifest sentences: ${Object.keys(manifest.sentences).length}`);
  if (errors > 0) console.log('Re-run to retry failed files (already-generated will be skipped).');
}

main().catch(err => {
  console.error('Fatal:', err);
  process.exit(1);
});
