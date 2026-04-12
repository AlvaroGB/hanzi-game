#!/usr/bin/env node
/**
 * generate-sentence-audio.mjs — Generate bundled audio for HSK example sentences.
 *
 * Uses eleven_v3 by default, with an optional macOS `say` + ffmpeg fallback.
 *
 * Usage:
 *   ELEVENLABS_API_KEY=xxx node scripts/generate-sentence-audio.mjs [options]
 *
 * Options:
 *   --hsk N              Only generate sentences for HSK level N (default: 1)
 *   --hsk extra          Only generate sentences for Extra words (HSK 0)
 *   --all                Generate for all HSK levels
 *   --engine say         Use local macOS voices instead of ElevenLabs
 *   --dry-run            Show what would be generated without calling the API
 *   --test N             Generate only the first N sentences (for testing)
 *   --force              Regenerate even if the file already exists
 *   --fix "s1","s2"      Regenerate specific sentences (comma-separated zh texts)
 *   --replace-voices id1,id2  Regenerate all sentences originally assigned to these voice IDs
 *   --normalize          Run loudness normalization (EBU R128, -16 LUFS) after generation
 */

import { readFileSync, writeFileSync, existsSync, mkdirSync, unlinkSync } from 'fs';
import { createHash } from 'crypto';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { execSync, execFileSync, spawnSync } from 'child_process';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');

// ── Config ──────────────────────────────────────────────────────────────────
const API_BASE = 'https://api.elevenlabs.io';
const API_KEY = process.env.ELEVENLABS_API_KEY;
const MODEL_ID = 'eleven_v3';
const OUTPUT_FORMAT = 'mp3_44100_128';
const DELAY_MS = 400; // ms between requests to stay under rate limits

// ── Voice pool — verified native Mandarin speakers for eleven_v3 ────────────
// Shared with generate-audio.mjs vocab pool for consistency
const MANDARIN_VOICES = [
  { id: '2I36mEahS1u7ZnTKUoaB', name: 'Lao Dao',    desc: 'Beijing standard Mandarin male, broadcast-quality' },
  { id: '9DMBSOAnMDPiFAsz1ZGK', name: 'Xiaoxi',     desc: 'Chinese-American female, friendly and clear' },
  { id: 'YxbjaPemDJV2xlfvkiIG', name: 'Yun',        desc: 'Elegant Chinese female, sweet and gentle' },
  { id: 'pTOe8BQRdydOEIgv0wFL', name: 'LiuPing',    desc: 'Native Mandarin female, professional and clear' },
  { id: 'DowyQ68vDpgFYdWVGjc3', name: 'Jason Chen',  desc: 'Deep magnetic Chinese male' },
];

// ── Retired voices (kept for --replace-voices lookups) ──────────────────────
const RETIRED_VOICES = [
  { id: 'ByhETIclHirOlWnWKhHc', name: 'ShanShan',   reason: 'Echo/reverb issues, pronunciation errors' },
  { id: '5qr5FEpvZGzmVOPBS55W', name: 'Zi Yue',     reason: 'Unnatural delivery' },
];

const LOCAL_MANDARIN_VOICES = [
  { id: 'tingting', name: 'Tingting', sayName: 'Tingting' },
  { id: 'flo', name: 'Flo', sayName: 'Flo (Chinese (China mainland))' },
  { id: 'reed', name: 'Reed', sayName: 'Reed (Chinese (China mainland))' },
  { id: 'shelley', name: 'Shelley', sayName: 'Shelley (Chinese (China mainland))' },
];

// Voice settings tuned for eleven_v3 (cleaner, less reverb than v2 defaults)
const VOICE_SETTINGS = {
  stability: 0.75,
  similarity_boost: 0.80,
  style: 0.10,
  use_speaker_boost: true,
  speed: 0.90,
};

// ── Original voice pool (for computing which voice originally recorded each sentence) ──
const ORIGINAL_VOICES = [
  { id: 'ByhETIclHirOlWnWKhHc', name: 'ShanShan' },   // index 0
  { id: 'MI36FIkp9wRP7cpWKPTl', name: 'Evan Zhao' },  // index 1
  { id: '5qr5FEpvZGzmVOPBS55W', name: 'Zi Yue' },     // index 2
];

// ── CLI args ────────────────────────────────────────────────────────────────
const args = process.argv.slice(2);
const dryRun    = args.includes('--dry-run');
const force     = args.includes('--force');
const allHsk    = args.includes('--all');
const normalize = args.includes('--normalize');
const flagVal = (f) => { const i = args.indexOf(f); return i >= 0 && args[i + 1] ? args[i + 1] : null; };
const engine       = flagVal('--engine') || 'elevenlabs';
const hskArg       = flagVal('--hsk');
const hskScope     = allHsk ? 'all' : (!hskArg ? 1 : (hskArg === 'extra' ? 'extra' : parseInt(hskArg, 10)));
const testLimit    = flagVal('--test') ? parseInt(flagVal('--test'), 10) : 0;
const fixSentences = flagVal('--fix') ? flagVal('--fix').split(',').map(s => s.trim()) : [];
const replaceVoiceIds = flagVal('--replace-voices') ? flagVal('--replace-voices').split(',').map(s => s.trim()) : [];

if (engine === 'elevenlabs' && !API_KEY && !dryRun) {
  console.error('Error: ELEVENLABS_API_KEY environment variable is required.');
  console.error('Get your API key at: https://elevenlabs.io → Settings → API Keys');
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

function generateLocalAudio(text, voiceName, outputPath) {
  const tempAiff = outputPath.replace(/\.mp3$/, '.aiff');
  execFileSync('say', ['-v', voiceName, '-r', '180', '-o', tempAiff, text], { stdio: 'pipe' });
  execFileSync('ffmpeg', ['-y', '-i', tempAiff, '-ar', '44100', '-b:a', '128k', outputPath], { stdio: 'pipe' });
  try { unlinkSync(tempAiff); } catch (_) {}
}

function detectSpeechBounds(filePath) {
  const result = spawnSync(
    'ffmpeg',
    ['-v', 'error', '-i', filePath, '-f', 'f32le', '-ac', '1', '-ar', '16000', 'pipe:1'],
    { encoding: null, stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 128 * 1024 * 1024 }
  );
  if (result.error || result.status !== 0) {
    return { trimStartSec: 0, trimDurationSec: null };
  }

  const samples = new Float32Array(
    result.stdout.buffer,
    result.stdout.byteOffset,
    Math.floor(result.stdout.byteLength / 4)
  );
  const sampleRate = 16000;
  const frameSize = 80;
  const frameCount = Math.ceil(samples.length / frameSize);
  const rmsFrames = new Array(frameCount);
  let maxRms = 0;

  for (let frame = 0; frame < frameCount; frame += 1) {
    const start = frame * frameSize;
    const end = Math.min(samples.length, start + frameSize);
    let sumSquares = 0;
    for (let i = start; i < end; i += 1) sumSquares += samples[i] * samples[i];
    const rms = Math.sqrt(sumSquares / Math.max(1, end - start));
    rmsFrames[frame] = rms;
    if (rms > maxRms) maxRms = rms;
  }

  const threshold = Math.max(maxRms * 0.12, 0.0035);
  let onsetFrame = 0;
  while (onsetFrame < frameCount && rmsFrames[onsetFrame] < threshold) onsetFrame += 1;
  let offsetFrame = frameCount - 1;
  while (offsetFrame >= 0 && rmsFrames[offsetFrame] < threshold) offsetFrame -= 1;

  const durationSec = samples.length / sampleRate;
  if (offsetFrame < onsetFrame) return { trimStartSec: 0, trimDurationSec: durationSec };

  const onsetMs = onsetFrame * 5;
  const offsetMs = (offsetFrame + 1) * 5;
  const trimStartSec = Math.max(0, (onsetMs - 30) / 1000);
  const trimEndSec = Math.min(durationSec, offsetMs / 1000);
  return {
    trimStartSec,
    trimDurationSec: Math.max(0.08, trimEndSec - trimStartSec),
  };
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

  const targetWords = hskScope === 'all'
    ? vocab
    : hskScope === 'extra'
      ? vocab.filter(v => v.hsk === 0)
      : vocab.filter(v => v.hsk === hskScope);

  const seen = new Set();
  const result = [];
  for (const word of targetWords) {
    const sents = sentMap[word.id] || sentMap[word.hanzi];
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

/**
 * Determine the original voice that recorded a sentence at a given index.
 * This replicates the original rotation: ORIGINAL_VOICES[i % 3].
 */
function getOriginalVoice(index) {
  return ORIGINAL_VOICES[index % ORIGINAL_VOICES.length];
}

// ── Loudness normalization (EBU R128, -16 LUFS) ────────────────────────────
function normalizeFile(filePath) {
  try {
    const tmpPath = filePath.replace('.mp3', '_norm.mp3');
    const bounds = detectSpeechBounds(filePath);
    execSync(
      `ffmpeg -y -i "${filePath}" ${bounds.trimDurationSec ? `-ss ${bounds.trimStartSec.toFixed(3)} -t ${bounds.trimDurationSec.toFixed(3)}` : ''} -af "loudnorm=I=-16:TP=-1.5:LRA=11,apad=pad_dur=0.12" -ar 44100 -ac 1 -b:a 128k "${tmpPath}" 2>/dev/null`,
      { stdio: 'pipe' }
    );
    execSync(`mv "${tmpPath}" "${filePath}"`, { stdio: 'pipe' });
    return true;
  } catch (_) {
    return false;
  }
}

// ── Main ─────────────────────────────────────────────────────────────────────
async function main() {
  const sentences = loadSentences();
  const hskLabel = hskScope === 'all' ? 'all HSK levels' : hskScope === 'extra' ? 'Extra' : `HSK ${hskScope}`;
  const activeVoices = engine === 'say' ? LOCAL_MANDARIN_VOICES : MANDARIN_VOICES;
  console.log(`\nSentences for ${hskLabel}: ${sentences.length} unique`);
  console.log(`Engine: ${engine}`);
  if (engine === 'elevenlabs') console.log(`Model: ${MODEL_ID}`);
  console.log(`Voices (rotating): ${activeVoices.map(v => v.name).join(', ')}`);
  if (replaceVoiceIds.length > 0) {
    const names = replaceVoiceIds.map(id => {
      const v = [...ORIGINAL_VOICES, ...RETIRED_VOICES].find(v => v.id === id);
      return v ? `${v.name} (${id})` : id;
    });
    console.log(`Replacing voices: ${names.join(', ')}`);
  }
  if (fixSentences.length > 0) {
    console.log(`Fixing specific sentences: ${fixSentences.length}`);
  }
  console.log(`Mode: ${force ? 'force' : 'incremental'}${dryRun ? ' (dry run)' : ''}${testLimit ? ` (test: first ${testLimit})` : ''}${normalize ? ' (+normalize)' : ''}\n`);

  const sentDir      = resolve(ROOT, 'public/audio/sentences');
  const manifestPath = resolve(ROOT, 'public/audio/manifest.json');
  mkdirSync(sentDir, { recursive: true });

  const manifest = loadManifest(manifestPath);

  // Build fix set for quick lookup
  const fixSet = new Set(fixSentences);

  // Plan work items
  const items = [];
  for (let i = 0; i < sentences.length; i++) {
    const text    = sentences[i].zh;
    const hash    = md5(text);
    const relPath = `sentences/${hash}.mp3`;
    const absPath = resolve(ROOT, 'public/audio', relPath);
    manifest.sentences[text] = relPath;

    // Determine if this sentence needs (re)generation
    const originalVoice = getOriginalVoice(i);
    const needsReplace = replaceVoiceIds.includes(originalVoice.id);
    const needsFix = fixSet.has(text);
    const needsGenerate = force || needsReplace || needsFix || !existsSync(absPath);

    if (!needsGenerate) continue;

    // Assign new voice from the active pool
    const voice = activeVoices[i % activeVoices.length];
    items.push({
      text, relPath, absPath, voice,
      reason: needsFix ? 'fix' : needsReplace ? `replace ${originalVoice.name}` : force ? 'force' : 'new',
    });
  }

  const skipped = sentences.length - items.length;
  if (skipped > 0) console.log(`Skipping ${skipped} files (already exist / not targeted)\n`);

  const toGenerate = testLimit > 0 ? items.slice(0, testLimit) : items;

  if (toGenerate.length === 0) {
    console.log('Nothing to generate — all files exist or no matches. Use --force to regenerate all.');
    writeFileSync(manifestPath, JSON.stringify(manifest, null, 0), 'utf-8');
    return;
  }

  // Show breakdown by reason
  const byReason = {};
  for (const item of toGenerate) {
    byReason[item.reason] = (byReason[item.reason] || 0) + 1;
  }
  console.log(`Will generate ${toGenerate.length} files:`);
  for (const [reason, count] of Object.entries(byReason)) {
    console.log(`  ${reason}: ${count}`);
  }
  console.log();

  if (dryRun) {
    for (const item of toGenerate.slice(0, 30)) {
      console.log(`  ${item.relPath}  ← "${item.text}"  [${item.voice.name}]  (${item.reason})`);
    }
    if (toGenerate.length > 30) console.log(`  ... and ${toGenerate.length - 30} more`);
    writeFileSync(manifestPath, JSON.stringify(manifest, null, 0), 'utf-8');
    console.log(`\nManifest updated: ${Object.keys(manifest.sentences).length} sentences mapped`);
    return;
  }

  let done = 0, errors = 0, totalBytes = 0;
  const startTime = Date.now();

  for (const item of toGenerate) {
    try {
      if (engine === 'say') {
        generateLocalAudio(item.text, item.voice.sayName, item.absPath);
      } else {
        const bytes = await generateAudio(item.text, item.voice.id, item.absPath);
        totalBytes += bytes;
      }

      // Optional loudness normalization
      if (normalize) normalizeFile(item.absPath);

      const fileBytes = existsSync(item.absPath) ? readFileSync(item.absPath).length : 0;
      if (engine === 'say') totalBytes += fileBytes;

      done++;
      const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
      const eta = done < toGenerate.length
        ? ((Date.now() - startTime) / done * (toGenerate.length - done) / 1000 / 60).toFixed(1)
        : '0';
      console.log(`✓ ${done}/${toGenerate.length}  [${item.voice.name}]  "${item.text}"  →  ${item.relPath}  (${(fileBytes / 1024).toFixed(1)}KB)  [${elapsed}s ETA ${eta}m]  (${item.reason})`);
    } catch (err) {
      errors++;
      console.error(`✗ ${done + errors}/${toGenerate.length}  "${item.text}"  —  ${err.message}`);

      if (engine === 'elevenlabs' && err.message.includes('quota_exceeded')) {
        console.error('\n⚠ Quota exceeded — stopping. Re-run to resume (already-generated files will be skipped).');
        break;
      }
      if (engine === 'elevenlabs' && err.message.includes('429')) {
        console.log('  Rate limited, waiting 30s...');
        await sleep(30000);
        try {
          const bytes = await generateAudio(item.text, item.voice.id, item.absPath);
          if (normalize) normalizeFile(item.absPath);
          totalBytes += bytes;
          done++; errors--;
          console.log(`  ✓ Retry succeeded: "${item.text}"`);
        } catch (e2) {
          console.error(`  ✗ Retry failed: ${e2.message}`);
        }
      }
    }

    // Persist manifest after each batch of 10 so partial runs are resumable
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
