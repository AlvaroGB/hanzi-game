#!/usr/bin/env node
/**
 * generate-audio.mjs — Batch-generate recorded Chinese pronunciation assets via ElevenLabs.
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
 *   --fix-readings       Regenerate all multi-reading disambiguation audio
 *   --fix-reading-ids    Regenerate specific multi-reading IDs (comma-separated)
 *   --sentences-only     Only generate example sentence audio
 *   --hsk N              Filter sentence generation to HSK level N (default: all)
 *   --fix-sentences s1,s2  Regenerate specific sentences (comma-separated zh texts)
 */

import { readFileSync, writeFileSync, existsSync, mkdirSync, rmSync, renameSync } from 'fs';
import { createHash } from 'crypto';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { spawnSync } from 'child_process';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');

// ── Config ──────────────────────────────────────────────────
const API_BASE = 'https://api.elevenlabs.io';
const API_KEY = process.env.ELEVENLABS_API_KEY;
const MODEL_ID = 'eleven_v3';
const OUTPUT_FORMAT = 'mp3_44100_128';
const DELAY_MS = 350; // delay between requests to avoid rate limits

// ── Default voice pools (whitelisted production voices only) ──
const DEFAULT_VOCAB_VOICES = [
  '2I36mEahS1u7ZnTKUoaB', // Lao Dao — Beijing standard Mandarin male, broadcast-quality
  'pTOe8BQRdydOEIgv0wFL', // LiuPing — native Mandarin female, professional and clear
  // Removed Zi Yue and Adam Li from the default Mandarin rotation after repeated
  // user-reviewed clipped onsets in HSK word/sentence recordings.
  // Removed Vincent after fresh short-word probe runs showed a consistently
  // higher background-noise floor than the remaining production voices.
];

// Deep, commanding Chinese male voices for battle cries
const DEFAULT_BATTLE_VOICES = [
  '2I36mEahS1u7ZnTKUoaB', // Lao Dao — Beijing anchor male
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
const fixReadings = args.includes('--fix-readings');
const fixReadingIds = flagVal('--fix-reading-ids') ? flagVal('--fix-reading-ids').split(',').map(s => s.trim()) : [];
const sentencesOnly = args.includes('--sentences-only');
const hskLevel = flagVal('--hsk') !== null ? parseInt(flagVal('--hsk'), 10) : -1;
const fixSentences = flagVal('--fix-sentences') ? flagVal('--fix-sentences').split(',').map(s => s.trim()) : [];

// Voice configuration
const vocabVoices = flagVal('--voices')
  ? flagVal('--voices').split(',').map(s => s.trim())
  : DEFAULT_VOCAB_VOICES;
const battleVoices = flagVal('--voice-battle')
  ? flagVal('--voice-battle').split(',').map(s => s.trim())
  : DEFAULT_BATTLE_VOICES;

// ── Multi-reading disambiguation overrides ──────────────────
// Characters with multiple pronunciations where TTS picks the wrong reading.
// collision=true → needs separate file in manifest.readings (shares hanzi with another entry)
// collision=false → just regenerate the existing manifest.words entry with better TTS text
const READING_OVERRIDES = {
  // ── Single-char collisions: TTS picks the default reading, non-default entry is wrong ──
  // Use pinyin as TTS text so the voice produces just the target syllable
  '教_religion':  { ttsText: 'jiào',   pinyin: 'jiào',   collision: true },  // TTS default: jiāo
  '重_again':     { ttsText: 'chóng',  pinyin: 'chóng',  collision: true },  // TTS default: zhòng
  '少_young':     { ttsText: 'shào',   pinyin: 'shào',   collision: true },  // TTS default: shǎo
  '着_touch':     { ttsText: 'zháo',   pinyin: 'zháo',   collision: true },  // TTS default: zhe
  '地_de':        { ttsText: 'de',     pinyin: 'de',     collision: true },  // TTS default: dì
  '干_dry':       { ttsText: 'gān',    pinyin: 'gān',    collision: true },  // TTS default: gàn
  '还_return':    { ttsText: 'huán',   pinyin: 'huán',   collision: true },  // TTS default: hái
  '背_back':      { ttsText: 'bēi',    pinyin: 'bēi',    collision: true },  // TTS default: bèi
  '背_carry':     { ttsText: 'bēi',    pinyin: 'bēi',    collision: true },  // TTS default: bèi (same reading as _back)
  '为_act_as':    { ttsText: 'wéi',    pinyin: 'wéi',    collision: true },  // TTS default: wèi
  '发_hair':      { ttsText: 'fà',     pinyin: 'fà',     collision: true },  // TTS default: fā
  '只_mw':        { ttsText: 'zhī',    pinyin: 'zhī',    collision: true },  // TTS default: zhǐ
  '数_count':     { ttsText: 'shǔ',    pinyin: 'shǔ',    collision: true },  // TTS default: shù
  '倒_fall':      { ttsText: 'dǎo',    pinyin: 'dǎo',    collision: true },  // TTS default: dào
  '假_vacation':  { ttsText: 'jià',    pinyin: 'jià',    collision: true },  // TTS default: jiǎ
  '得_de':        { ttsText: 'de',     pinyin: 'de',     collision: true },  // TTS default: dé
  '长_grow':      { ttsText: 'zhǎng',  pinyin: 'zhǎng',  collision: true },  // TTS default: cháng
  '空_free_time': { ttsText: 'kòng',   pinyin: 'kòng',   collision: true },  // TTS default: kōng
  '种_plant':     { ttsText: 'zhòng',  pinyin: 'zhòng',  collision: true },  // TTS default: zhǒng
  '乐_music':     { ttsText: 'yuè',    pinyin: 'yuè',    collision: true },  // TTS default: lè

  // ── Non-collision wrong readings: just regenerate existing audio with hint ──
  '血':           { ttsText: 'xiě',    pinyin: 'xiě',    collision: false }, // TTS likely: xuè
  '大夫':         { ttsText: '大夫',       pinyin: 'dàifu',  collision: false }, // TTS may say dàfū
  '暖和':         { ttsText: '暖和',       pinyin: 'nuǎnhuo', collision: false },
  '便宜':         { ttsText: '便宜',       pinyin: 'piányi', collision: false },
  '头发':         { ttsText: '头发',       pinyin: 'tóufa',  collision: false },
  '折腾':         { ttsText: '折腾',       pinyin: 'zhēteng', collision: false },
  '萝卜':         { ttsText: '萝卜',       pinyin: 'luóbo',  collision: false },
  '好奇':         { ttsText: '好奇',       pinyin: 'hàoqí',  collision: false },
  '爱好':         { ttsText: '爱好',       pinyin: 'àihào',  collision: false },
  '的确':         { ttsText: '的确',       pinyin: 'díquè',  collision: false },
  '似的':         { ttsText: '似的',       pinyin: 'shìde',  collision: false },
  '空调':         { ttsText: '空调',       pinyin: 'kōngtiáo', collision: false },
  '调整':         { ttsText: '调整',       pinyin: 'tiáozhěng', collision: false },
  '要求':         { ttsText: '要求',       pinyin: 'yāoqiú', collision: false },
  '相机':         { ttsText: '相机',       pinyin: 'xiàngjī', collision: false },
  '照相':         { ttsText: '照相',       pinyin: 'zhàoxiàng', collision: false },
  '尽量':         { ttsText: '尽量',       pinyin: 'jǐnliàng', collision: false },
  '尽管':         { ttsText: '尽管',       pinyin: 'jǐnguǎn', collision: false },
  '几乎':         { ttsText: '几乎',       pinyin: 'jīhū',   collision: false },
  '处理':         { ttsText: '处理',       pinyin: 'chǔlǐ',  collision: false },
};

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

function loadSentences(hskFilter) {
  const vocabPath = resolve(ROOT, 'src/hsk-vocabulary.json');
  const sentencesPath = resolve(ROOT, 'src/example-sentences.json');
  const vocab = JSON.parse(readFileSync(vocabPath, 'utf-8'));
  const allSentences = JSON.parse(readFileSync(sentencesPath, 'utf-8'));

  const targetVocab = hskFilter >= 0
    ? vocab.filter(v => v.hsk === hskFilter)
    : vocab;

  const seen = new Set();
  const sentences = [];
  for (const word of targetVocab) {
    const wordSentences = allSentences[word.id];
    if (!wordSentences) continue;
    for (const sentence of wordSentences) {
      if (seen.has(sentence.zh)) continue;
      seen.add(sentence.zh);
      sentences.push(sentence);
    }
  }
  return sentences;
}

async function loadBattleCries() {
  return [];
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

const run = (cmd, cmdArgs, label) => {
  const result = spawnSync(cmd, cmdArgs, {
    cwd: ROOT,
    encoding: 'utf8',
    stdio: 'pipe',
    env: process.env,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`${label}: ${(result.stderr || result.stdout || '').trim().slice(0, 400)}`);
  }
};

const detectSpeechBounds = (absPath) => {
  const result = spawnSync(
    'ffmpeg',
    ['-v', 'error', '-i', absPath, '-f', 'f32le', '-ac', '1', '-ar', '16000', 'pipe:1'],
    { cwd: ROOT, encoding: null, stdio: ['ignore', 'pipe', 'pipe'], env: process.env, maxBuffer: 128 * 1024 * 1024 }
  );
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`ffmpeg decode ${absPath}: ${(result.stderr || Buffer.from('')).toString('utf8').trim().slice(0, 400)}`);
  }

  const samples = new Float32Array(
    result.stdout.buffer,
    result.stdout.byteOffset,
    Math.floor(result.stdout.byteLength / 4)
  );
  const sampleRate = 16000;
  const frameSize = 80; // 5 ms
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
  if (offsetFrame < onsetFrame) {
    return { trimStartSec: 0, trimDurationSec: durationSec };
  }

  const onsetMs = onsetFrame * 5;
  const offsetMs = (offsetFrame + 1) * 5;
  const trimStartSec = Math.max(0, (onsetMs - 30) / 1000);
  const trimEndSec = Math.min(durationSec, offsetMs / 1000);
  return {
    trimStartSec,
    trimDurationSec: Math.max(0.08, trimEndSec - trimStartSec),
  };
};

const cleanupSpeechFile = (absPath) => {
  const tempPath = `${absPath}.clean.mp3`;
  try {
    const bounds = detectSpeechBounds(absPath);
    run('ffmpeg', [
      '-y',
      '-i', absPath,
      '-ss', bounds.trimStartSec.toFixed(3),
      '-t', bounds.trimDurationSec.toFixed(3),
      '-vn',
      '-ar', '44100',
      '-ac', '1',
      '-af',
      'loudnorm=I=-18:TP=-1.5:LRA=11,apad=pad_dur=0.12',
      '-codec:a', 'libmp3lame',
      '-b:a', '128k',
      tempPath,
    ], `ffmpeg cleanup ${absPath}`);
    renameSync(tempPath, absPath);
  } finally {
    rmSync(tempPath, { force: true });
  }
};

// Voice name lookup for logging
const VOICE_NAMES = {
  '2I36mEahS1u7ZnTKUoaB': 'Lao Dao',
  'pTOe8BQRdydOEIgv0wFL': 'LiuPing',
  'WkcRFJo38X9XEP8kGExm': 'Vincent',
  '5qr5FEpvZGzmVOPBS55W': 'Zi Yue',
  'hZTuv9Zqrq4yHYrEmF1r': 'Adam Li',
};
const voiceName = (id) => VOICE_NAMES[id] || id.slice(0, 8);

function loadManifest(manifestPath) {
  const empty = { version: 1, words: {}, cries: {}, readings: {}, sentences: {} };
  if (!existsSync(manifestPath)) return empty;
  try {
    const existing = JSON.parse(readFileSync(manifestPath, 'utf-8'));
    return {
      version: 1,
      words: existing.words || {},
      cries: existing.cries || {},
      readings: existing.readings || {},
      sentences: existing.sentences || {},
    };
  } catch (_) {
    return empty;
  }
}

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
        cleanupSpeechFile(outPath);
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
    let manifest = loadManifest(manifestPath);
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

  // ── Fix-readings mode: regenerate multi-reading disambiguation audio ──
  if (fixReadings || fixReadingIds.length > 0) {
    const wordsDir = resolve(ROOT, 'public/audio/words');
    mkdirSync(wordsDir, { recursive: true });
    const vocabSettings = { stability: 1.0, similarity_boost: 0.8, style: 0.3, speed: 0.9 };
    const manifestPath = resolve(ROOT, 'public/audio/manifest.json');
    let manifest = loadManifest(manifestPath);

    const entries = fixReadingIds.length > 0
      ? fixReadingIds.map(id => [id, READING_OVERRIDES[id]]).filter(([, override]) => !!override)
      : Object.entries(READING_OVERRIDES);
    console.log(`\nFix-readings mode: regenerating ${entries.length} disambiguation audio(s)...\n`);
    let ok = 0, fail = 0;
    for (let i = 0; i < entries.length; i++) {
      const [id, override] = entries[i];
      // collision entries: use md5(id) for unique filename, store in manifest.readings
      // non-collision entries: use md5(hanzi/id) for existing filename, store in manifest.words
      const hash = override.collision ? md5(id) : md5(id);
      const rel = `words/${hash}.mp3`;
      const outPath = resolve(ROOT, 'public/audio', rel);
      const voiceId = vocabVoices[i % vocabVoices.length];

      if (dryRun) {
        console.log(`  [dry] ${i + 1}/${entries.length}  "${id}" → tts="${override.ttsText}" → ${rel}  [${voiceName(voiceId)}]`);
        if (override.collision) manifest.readings[id] = rel;
        else manifest.words[id] = rel;
        ok++;
        continue;
      }

      try {
        const size = await generateAudio(override.ttsText, voiceId, vocabSettings, outPath);
        cleanupSpeechFile(outPath);
        if (override.collision) {
          manifest.readings[id] = rel;
        } else {
          // Non-collision: update the words entry keyed by hanzi (id IS the hanzi for these)
          manifest.words[id] = rel;
        }
        console.log(`  ✓ ${i + 1}/${entries.length}  "${id}" (${override.pinyin}) → tts="${override.ttsText}" → ${rel}  [${voiceName(voiceId)}]  (${(size / 1024).toFixed(1)}KB)`);
        ok++;
      } catch (err) {
        console.error(`  ✗ "${id}" — ${err.message}`);
        fail++;
      }
      if (i < entries.length - 1) await sleep(DELAY_MS);
    }
    writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
    console.log(`\nDone! Fixed ${ok} reading(s), ${fail} error(s).`);
    console.log(`Manifest readings: ${Object.keys(manifest.readings).length} entries`);
    return;
  }

  if (fixSentences.length > 0) {
    const sentDir = resolve(ROOT, 'public/audio/sentences');
    mkdirSync(sentDir, { recursive: true });
    const sentSettings = { stability: 1.0, similarity_boost: 0.8, style: 0.3, speed: 0.85 };
    const manifestPath = resolve(ROOT, 'public/audio/manifest.json');
    let manifest = loadManifest(manifestPath);
    console.log(`\nFix-sentences mode: regenerating ${fixSentences.length} sentence(s)...\n`);
    let ok = 0, fail = 0;
    for (let i = 0; i < fixSentences.length; i++) {
      const text = fixSentences[i];
      const hash = md5(text);
      const rel = `sentences/${hash}.mp3`;
      const outPath = resolve(ROOT, 'public/audio', rel);
      const origIdx = i % vocabVoices.length;
      const newIdx = (origIdx + 1) % vocabVoices.length;
      const voiceId = vocabVoices[newIdx];
      try {
        const size = await generateAudio(text, voiceId, sentSettings, outPath);
        cleanupSpeechFile(outPath);
        manifest.sentences[text] = rel;
        console.log(`  ✓ ${i + 1}/${fixSentences.length}  "${text}" → ${rel}  [${voiceName(voiceId)}]  (${(size / 1024).toFixed(1)}KB)`);
        ok++;
      } catch (err) {
        console.error(`  ✗ "${text}" — ${err.message}`);
        fail++;
      }
      if (i < fixSentences.length - 1) await sleep(DELAY_MS);
    }
    writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
    console.log(`\nDone! Fixed ${ok} sentence(s), ${fail} error(s).`);
    return;
  }

  // Ensure output directories exist
  const wordsDir = resolve(ROOT, 'public/audio/words');
  const criesDir = resolve(ROOT, 'public/audio/cries');
  const sentDir = resolve(ROOT, 'public/audio/sentences');
  mkdirSync(wordsDir, { recursive: true });
  mkdirSync(criesDir, { recursive: true });
  mkdirSync(sentDir, { recursive: true });

  // Load data
  let vocabWords = [];
  let battleCries = [];
  let sentenceList = [];

  if (wordsOnly) {
    vocabWords = loadVocabWords();
  } else if (criesOnly) {
    battleCries = await loadBattleCries();
  } else if (sentencesOnly) {
    sentenceList = loadSentences(hskLevel);
  } else {
    vocabWords = loadVocabWords();
    battleCries = await loadBattleCries();
    sentenceList = loadSentences(hskLevel);
  }

  // Deduplicate
  const uniqueWords = [...new Set(vocabWords)];
  const uniqueCries = [...new Set(battleCries)];
  const uniqueSentences = sentenceList;

  console.log(`Vocab words: ${uniqueWords.length} (${vocabVoices.length} rotating voices)`);
  console.log(`  Voices: ${vocabVoices.map(v => voiceName(v)).join(', ')}`);
  console.log(`Battle cries: ${uniqueCries.length} (${battleVoices.length} rotating voices)`);
  console.log(`  Voices: ${battleVoices.map(v => voiceName(v)).join(', ')}`);
  if (uniqueSentences.length > 0) {
    console.log(`Sentences: ${uniqueSentences.length} unique (${vocabVoices.length} rotating voices)${hskLevel >= 0 ? ` [HSK ${hskLevel}]` : ''}`);
    console.log(`  Voices: ${vocabVoices.map(v => voiceName(v)).join(', ')}`);
  }
  console.log(`Total characters: ${[...uniqueWords, ...uniqueCries, ...uniqueSentences.map(s => s.zh)].reduce((s, t) => s + t.length, 0)}`);
  console.log(`Mode: ${incremental ? 'incremental' : 'full'}${dryRun ? ' (dry run)' : ''}${testLimit ? ` (test: first ${testLimit})` : ''}\n`);

  // Build manifest — load existing manifest first so filtered runs don't clobber other categories
  const manifestPath = resolve(ROOT, 'public/audio/manifest.json');
  let manifest = loadManifest(manifestPath);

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

  let sentenceVoiceIdx = 0;
  for (const sentence of uniqueSentences) {
    const text = sentence.zh;
    const hash = md5(text);
    const relPath = `sentences/${hash}.mp3`;
    const absPath = resolve(ROOT, 'public/audio', relPath);
    manifest.sentences[text] = relPath;
    if (incremental && existsSync(absPath)) continue;
    const voice = vocabVoices[sentenceVoiceIdx % vocabVoices.length];
    sentenceVoiceIdx++;
    items.push({ text, category: 'sentences', voiceId: voice, absPath, relPath });
  }

  const skipped = (uniqueWords.length + uniqueCries.length + uniqueSentences.length) - items.length;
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
    console.log(`\nManifest written: ${manifestPath} (${Object.keys(manifest.words).length} words, ${Object.keys(manifest.cries).length} cries, ${Object.keys(manifest.sentences).length} sentences)`);
    return;
  }

  // Voice settings
  // eleven_v3 requires stability ∈ {0.0, 0.5, 1.0} (Creative / Natural / Robust)
  const vocabSettings = { stability: 1.0, similarity_boost: 0.8, style: 0.3, speed: 0.9 };
  const battleSettings = { stability: 0.0, similarity_boost: 0.7, style: 0.5, speed: 0.8 };
  const sentSettings = { stability: 1.0, similarity_boost: 0.8, style: 0.3, speed: 0.85 };

  // Generate
  let done = 0;
  let totalBytes = 0;
  let errors = 0;
  const startTime = Date.now();

  for (const item of toGenerate) {
    const settings = item.category === 'cries'
      ? battleSettings
      : item.category === 'sentences'
        ? sentSettings
        : vocabSettings;

    try {
      const bytes = await generateAudio(item.text, item.voiceId, settings, item.absPath);
      if (item.category !== 'cries') cleanupSpeechFile(item.absPath);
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
          if (item.category !== 'cries') cleanupSpeechFile(item.absPath);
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
  console.log(`  Sentences: ${Object.keys(manifest.sentences).length}`);
}

main().catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});
