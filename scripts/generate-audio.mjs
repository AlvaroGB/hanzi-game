#!/usr/bin/env node
/**
 * generate-audio.mjs — Batch-generate Chinese pronunciation audio via ElevenLabs TTS.
 *
 * Usage:
 *   ELEVENLABS_API_KEY=xxx node scripts/generate-audio.mjs [options]
 *
 * Options:
 *   --incremental   Skip files that already exist
 *   --list-voices   List available voices and exit
 *   --voices        Comma-separated voice IDs for vocab (rotated for variety)
 *   --voice-battle  Voice ID for battle cries (deep male)
 *   --cries-only    Only generate battle cries
 *   --words-only    Only generate vocab words
 *   --dry-run       Show what would be generated without calling API
 *   --test N        Generate only the first N items (for testing)
 *   --fix w1,w2,..       Regenerate specific words (comma-separated hanzi) with next voice rotation
 *   --fix-cries c1,c2,.. Regenerate specific battle cries with next voice rotation
 */

import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs';
import { createHash } from 'crypto';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');

// ── Config ──────────────────────────────────────────────────
const API_BASE = 'https://api.elevenlabs.io';
const API_KEY = process.env.ELEVENLABS_API_KEY;
const MODEL_ID = 'eleven_v3';
const OUTPUT_FORMAT = 'mp3_44100_128';
const DELAY_MS = 350; // delay between requests to avoid rate limits

// ── Default voice pools (native Mandarin Chinese speakers) ──
// Curated mix of male + female Chinese voices for natural variety
const DEFAULT_VOCAB_VOICES = [
  '2I36mEahS1u7ZnTKUoaB', // Lao Dao — Beijing standard Mandarin male, broadcast-quality
  '9DMBSOAnMDPiFAsz1ZGK', // Xiaoxi — Chinese-American female, friendly and clear
  'YxbjaPemDJV2xlfvkiIG', // Yun — elegant Chinese female, sweet and gentle
  'pTOe8BQRdydOEIgv0wFL', // LiuPing — native Mandarin female, professional and clear
  'DowyQ68vDpgFYdWVGjc3', // Jason Chen — deep magnetic Chinese male
];

// Deep, commanding Chinese male voices for battle cries
const DEFAULT_BATTLE_VOICES = [
  'DowyQ68vDpgFYdWVGjc3', // Jason Chen — deep, magnetic male
  '2I36mEahS1u7ZnTKUoaB', // Lao Dao — Beijing anchor male
  'pU9NaAwkoR3v0Mrg3uKz', // Haoran — deep, calm and steady male
];

// Parse CLI args
const args = process.argv.slice(2);
const incremental = args.includes('--incremental');
const listVoices = args.includes('--list-voices');
const criesOnly = args.includes('--cries-only');
const wordsOnly = args.includes('--words-only');
const dryRun = args.includes('--dry-run');
const flagVal = (flag) => { const i = args.indexOf(flag); return i >= 0 && args[i + 1] ? args[i + 1] : null; };
const testLimit = flagVal('--test') ? parseInt(flagVal('--test'), 10) : 0;
const fixWords = flagVal('--fix') ? flagVal('--fix').split(',').map(s => s.trim()) : [];
const fixCries = flagVal('--fix-cries') ? flagVal('--fix-cries').split(',').map(s => s.trim()) : [];

// Voice configuration
const vocabVoices = flagVal('--voices')
  ? flagVal('--voices').split(',').map(s => s.trim())
  : DEFAULT_VOCAB_VOICES;
const battleVoices = flagVal('--voice-battle')
  ? flagVal('--voice-battle').split(',').map(s => s.trim())
  : DEFAULT_BATTLE_VOICES;

if (!API_KEY && !dryRun) {
  console.error('Error: ELEVENLABS_API_KEY environment variable is required.');
  console.error('Get your API key at: https://elevenlabs.io → Settings → API Keys');
  process.exit(1);
}

// ── Helpers ─────────────────────────────────────────────────
const md5 = (text) => createHash('md5').update(text).digest('hex').slice(0, 12);

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

async function apiRequest(path, options = {}) {
  const resp = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      'xi-api-key': API_KEY,
      ...options.headers,
    },
  });
  if (!resp.ok) {
    const body = await resp.text().catch(() => '');
    throw new Error(`API ${resp.status}: ${body.slice(0, 300)}`);
  }
  return resp;
}

// ── Voice Discovery ─────────────────────────────────────────
async function listAvailableVoices() {
  console.log('Fetching available voices...\n');
  const resp = await apiRequest('/v1/voices');
  const data = await resp.json();
  const voices = data.voices || [];

  if (voices.length === 0) {
    console.log('No voices found. Your account may need a subscription.');
    return;
  }

  console.log(`Found ${voices.length} voices (all work for Chinese via multilingual_v2):\n`);
  for (const v of voices) {
    const labels = v.labels || {};
    const gender = labels.gender || '?';
    const lang = labels.language || '?';
    const accent = labels.accent || '';
    console.log(`  ${v.voice_id}  ${v.name} — ${v.description?.slice(0, 80) || ''}  [${gender}]`);
  }

  console.log(`\nDefault vocab voices (rotated): ${DEFAULT_VOCAB_VOICES.join(', ')}`);
  console.log(`Default battle voices (rotated): ${DEFAULT_BATTLE_VOICES.join(', ')}`);
  console.log('\nOverride with: --voices id1,id2,id3 --voice-battle id1,id2');
}

// ── Data Loading ────────────────────────────────────────────
function loadVocabWords() {
  const vocabPath = resolve(ROOT, 'src/hsk-vocabulary.json');
  const vocab = JSON.parse(readFileSync(vocabPath, 'utf-8'));
  return vocab.map(v => v.hanzi);
}

function loadBattleCries() {
  const jsxPath = resolve(ROOT, 'src/HanziSamurai.jsx');
  const source = readFileSync(jsxPath, 'utf-8');

  const dialogueSection = source.slice(
    source.indexOf('const ENEMY_DIALOGUES = ['),
    source.indexOf('];', source.indexOf('const ENEMY_DIALOGUES = [')) + 2
  );

  const cries = [];
  const re = /hanzi:\s*'([^']+)'/g;
  let m;
  while ((m = re.exec(dialogueSection)) !== null) {
    cries.push(m[1]);
  }
  return cries;
}

// ── TTS Generation ──────────────────────────────────────────
async function generateAudio(text, voiceId, voiceSettings, outputPath) {
  const resp = await apiRequest(
    `/v1/text-to-speech/${voiceId}?output_format=${OUTPUT_FORMAT}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text,
        model_id: MODEL_ID,
        voice_settings: voiceSettings,
      }),
    }
  );

  const buffer = Buffer.from(await resp.arrayBuffer());
  writeFileSync(outputPath, buffer);
  return buffer.length;
}

// Voice name lookup for logging
const VOICE_NAMES = {
  '2I36mEahS1u7ZnTKUoaB': 'Lao Dao',
  '9DMBSOAnMDPiFAsz1ZGK': 'Xiaoxi',
  'YxbjaPemDJV2xlfvkiIG': 'Yun',
  'pTOe8BQRdydOEIgv0wFL': 'LiuPing',
  'DowyQ68vDpgFYdWVGjc3': 'Jason Chen',
  'pU9NaAwkoR3v0Mrg3uKz': 'Haoran',
};
const voiceName = (id) => VOICE_NAMES[id] || id.slice(0, 8);

// ── Main ────────────────────────────────────────────────────
async function main() {
  if (listVoices) {
    await listAvailableVoices();
    return;
  }

  // ── Fix mode: regenerate specific words with a different voice ──
  if (fixWords.length > 0) {
    const wordsDir = resolve(ROOT, 'public/audio/words');
    mkdirSync(wordsDir, { recursive: true });
    const vocabSettings = { stability: 1.0, similarity_boost: 0.8, style: 0.3, speed: 0.9 };
    const manifestPath = resolve(ROOT, 'public/audio/manifest.json');
    let manifest = { version: 1, words: {}, cries: {} };
    if (existsSync(manifestPath)) {
      try { manifest = JSON.parse(readFileSync(manifestPath, 'utf-8')); } catch (_) {}
    }
    console.log(`\nFix mode: regenerating ${fixWords.length} word(s)...\n`);
    let ok = 0, fail = 0;
    for (let i = 0; i < fixWords.length; i++) {
      const text = fixWords[i];
      const hash = md5(text);
      const rel = `words/${hash}.mp3`;
      const outPath = resolve(ROOT, 'public/audio', rel);
      // Pick a different voice than the original (rotate by +1)
      const origIdx = i % vocabVoices.length;
      const newIdx = (origIdx + 1) % vocabVoices.length;
      const voiceId = vocabVoices[newIdx];
      try {
        const size = await generateAudio(text, voiceId, vocabSettings, outPath);
        manifest.words[text] = rel;
        console.log(`  ✓ ${i + 1}/${fixWords.length}  "${text}" → ${rel}  [${voiceName(voiceId)}]  (${(size / 1024).toFixed(1)}KB)`);
        ok++;
      } catch (err) {
        console.error(`  ✗ "${text}" — ${err.message}`);
        fail++;
      }
      if (i < fixWords.length - 1) await sleep(DELAY_MS);
    }
    writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
    console.log(`\nDone! Fixed ${ok} word(s), ${fail} error(s).`);
    return;
  }

  // ── Fix-cries mode: regenerate specific battle cries with a different voice ──
  if (fixCries.length > 0) {
    const criesDir = resolve(ROOT, 'public/audio/cries');
    mkdirSync(criesDir, { recursive: true });
    const battleSettings = { stability: 0.0, similarity_boost: 0.7, style: 0.5, speed: 0.8 };
    const manifestPath = resolve(ROOT, 'public/audio/manifest.json');
    let manifest = { version: 1, words: {}, cries: {} };
    if (existsSync(manifestPath)) {
      try { manifest = JSON.parse(readFileSync(manifestPath, 'utf-8')); } catch (_) {}
    }
    console.log(`\nFix-cries mode: regenerating ${fixCries.length} battle cry(s)...\n`);
    let ok = 0, fail = 0;
    for (let i = 0; i < fixCries.length; i++) {
      const text = fixCries[i];
      const hash = md5(text);
      const rel = `cries/${hash}.mp3`;
      const outPath = resolve(ROOT, 'public/audio', rel);
      // Pick a different voice than the original (rotate by +1)
      const origIdx = i % battleVoices.length;
      const newIdx = (origIdx + 1) % battleVoices.length;
      const voiceId = battleVoices[newIdx];
      try {
        const size = await generateAudio(text, voiceId, battleSettings, outPath);
        manifest.cries[text] = rel;
        console.log(`  ✓ ${i + 1}/${fixCries.length}  "${text}" → ${rel}  [${voiceName(voiceId)}]  (${(size / 1024).toFixed(1)}KB)`);
        ok++;
      } catch (err) {
        console.error(`  ✗ "${text}" — ${err.message}`);
        fail++;
      }
      if (i < fixCries.length - 1) await sleep(DELAY_MS);
    }
    writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
    console.log(`\nDone! Fixed ${ok} battle cry(s), ${fail} error(s).`);
    return;
  }

  // Ensure output directories exist
  const wordsDir = resolve(ROOT, 'public/audio/words');
  const criesDir = resolve(ROOT, 'public/audio/cries');
  mkdirSync(wordsDir, { recursive: true });
  mkdirSync(criesDir, { recursive: true });

  // Load data
  const vocabWords = wordsOnly || !criesOnly ? loadVocabWords() : [];
  const battleCries = criesOnly || !wordsOnly ? loadBattleCries() : [];

  // Deduplicate
  const uniqueWords = [...new Set(vocabWords)];
  const uniqueCries = [...new Set(battleCries)];

  console.log(`Vocab words: ${uniqueWords.length} (${vocabVoices.length} rotating voices)`);
  console.log(`  Voices: ${vocabVoices.map(v => voiceName(v)).join(', ')}`);
  console.log(`Battle cries: ${uniqueCries.length} (${battleVoices.length} rotating voices)`);
  console.log(`  Voices: ${battleVoices.map(v => voiceName(v)).join(', ')}`);
  console.log(`Total characters: ${[...uniqueWords, ...uniqueCries].reduce((s, t) => s + t.length, 0)}`);
  console.log(`Mode: ${incremental ? 'incremental' : 'full'}${dryRun ? ' (dry run)' : ''}${testLimit ? ` (test: first ${testLimit})` : ''}\n`);

  // Build manifest — load existing manifest first so filtered runs don't clobber other categories
  const manifestPath = resolve(ROOT, 'public/audio/manifest.json');
  let manifest = { version: 1, words: {}, cries: {} };
  if (existsSync(manifestPath)) {
    try {
      const existing = JSON.parse(readFileSync(manifestPath, 'utf-8'));
      manifest = { version: 1, words: existing.words || {}, cries: existing.cries || {} };
    } catch (_) { /* start fresh if corrupt */ }
  }

  // Plan all items with voice assignment
  const items = [];
  let vocabVoiceIdx = 0;

  for (const text of uniqueWords) {
    const hash = md5(text);
    const relPath = `words/${hash}.mp3`;
    const absPath = resolve(ROOT, 'public/audio', relPath);
    manifest.words[text] = relPath;
    if (incremental && existsSync(absPath)) continue;
    // Round-robin voice assignment for variety
    const voice = vocabVoices[vocabVoiceIdx % vocabVoices.length];
    vocabVoiceIdx++;
    items.push({ text, category: 'words', voiceId: voice, absPath, relPath });
  }

  let battleVoiceIdx = 0;
  for (const text of uniqueCries) {
    const hash = md5(text);
    const relPath = `cries/${hash}.mp3`;
    const absPath = resolve(ROOT, 'public/audio', relPath);
    manifest.cries[text] = relPath;
    if (incremental && existsSync(absPath)) continue;
    const voice = battleVoices[battleVoiceIdx % battleVoices.length];
    battleVoiceIdx++;
    items.push({ text, category: 'cries', voiceId: voice, absPath, relPath });
  }

  const skipped = (uniqueWords.length + uniqueCries.length) - items.length;
  if (skipped > 0) console.log(`Skipping ${skipped} existing files (incremental mode)\n`);

  // Apply test limit
  const toGenerate = testLimit > 0 ? items.slice(0, testLimit) : items;

  if (dryRun) {
    console.log(`Would generate ${toGenerate.length} audio files:`);
    for (const item of toGenerate.slice(0, 30)) {
      console.log(`  ${item.relPath}  ← "${item.text}"  [${voiceName(item.voiceId)}]`);
    }
    if (toGenerate.length > 30) console.log(`  ... and ${toGenerate.length - 30} more`);

    // Still write manifest in dry-run for testing
    writeFileSync(manifestPath, JSON.stringify(manifest, null, 0), 'utf-8');
    console.log(`\nManifest written: ${manifestPath} (${Object.keys(manifest.words).length} words, ${Object.keys(manifest.cries).length} cries)`);
    return;
  }

  // Voice settings
  // eleven_v3 requires stability ∈ {0.0, 0.5, 1.0} (Creative / Natural / Robust)
  const vocabSettings = { stability: 1.0, similarity_boost: 0.8, style: 0.3, speed: 0.9 };
  const battleSettings = { stability: 0.0, similarity_boost: 0.7, style: 0.5, speed: 0.8 };

  // Generate
  let done = 0;
  let totalBytes = 0;
  let errors = 0;
  const startTime = Date.now();

  for (const item of toGenerate) {
    const settings = item.category === 'cries' ? battleSettings : vocabSettings;

    try {
      const bytes = await generateAudio(item.text, item.voiceId, settings, item.absPath);
      totalBytes += bytes;
      done++;
      const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
      const eta = done < toGenerate.length ? ((Date.now() - startTime) / done * (toGenerate.length - done) / 1000 / 60).toFixed(1) : '0';
      console.log(`✓ ${done}/${toGenerate.length}  "${item.text}" → ${item.relPath}  [${voiceName(item.voiceId)}]  (${(bytes / 1024).toFixed(1)}KB)  [${elapsed}s, ETA ${eta}min]`);
    } catch (err) {
      errors++;
      console.error(`✗ ${done + errors}/${toGenerate.length}  "${item.text}" — ${err.message}`);

      // On quota exceeded, stop immediately to avoid wasting time
      if (err.message.includes('quota_exceeded')) {
        console.error('\n⚠ Quota exceeded! Stopping to avoid further failed requests.');
        console.error('  Re-run with --incremental to resume when quota resets.');
        break;
      }

      // On rate limit, wait and retry once
      if (err.message.includes('429')) {
        console.log('  Rate limited, waiting 30s...');
        await sleep(30000);
        try {
          const bytes = await generateAudio(item.text, item.voiceId, settings, item.absPath);
          totalBytes += bytes;
          done++;
          errors--;
          console.log(`  ✓ Retry succeeded: "${item.text}"`);
        } catch (retryErr) {
          console.error(`  ✗ Retry failed: ${retryErr.message}`);
        }
      }
    }

    await sleep(DELAY_MS);
  }

  // Write manifest
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 0), 'utf-8');

  // Summary
  const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
  console.log(`\n${'='.repeat(50)}`);
  console.log(`Done! Generated ${done} files in ${elapsed}s`);
  console.log(`Total size: ${(totalBytes / 1024 / 1024).toFixed(1)} MB`);
  if (errors > 0) console.log(`Errors: ${errors} (re-run with --incremental to retry)`);
  console.log(`Manifest: ${manifestPath}`);
  console.log(`  Words: ${Object.keys(manifest.words).length}`);
  console.log(`  Cries: ${Object.keys(manifest.cries).length}`);
}

main().catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});
