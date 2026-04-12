#!/usr/bin/env node

import { existsSync, readFileSync, renameSync, rmSync, statSync } from 'fs';
import { spawnSync } from 'child_process';
import { dirname, resolve } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const AUDIO_ROOT = resolve(ROOT, 'public/audio');
const MANIFEST_PATH = resolve(AUDIO_ROOT, 'manifest.json');
const GENERATE_SCRIPT = resolve(ROOT, 'scripts/generate-audio.mjs');

const args = process.argv.slice(2);
const hasFlag = (flag) => args.includes(flag);
const getFlag = (flag) => {
  const idx = args.indexOf(flag);
  return idx >= 0 ? args[idx + 1] : null;
};

const repair = hasFlag('--repair');
const normalize = !hasFlag('--no-normalize');
const hskFilterRaw = getFlag('--hsk');
const hskFilter = hskFilterRaw
  ? new Set(hskFilterRaw.split(',').map(s => parseInt(s.trim(), 10)).filter(Boolean))
  : null;
const minWordMs = Number(getFlag('--min-word-ms') || 220);
const minReadingMs = Number(getFlag('--min-reading-ms') || minWordMs);
const minCryMs = Number(getFlag('--min-cry-ms') || 300);
const minSentenceMs = Number(getFlag('--min-sentence-ms') || 450);
const minBytes = Number(getFlag('--min-bytes') || 2500);
const probeWordBytes = Number(getFlag('--probe-word-bytes') || 7000);
const probeReadingBytes = Number(getFlag('--probe-reading-bytes') || probeWordBytes);
const probeCryBytes = Number(getFlag('--probe-cry-bytes') || 9000);
const probeSentenceBytes = Number(getFlag('--probe-sentence-bytes') || 12000);
const chunkSize = Number(getFlag('--chunk-size') || 40);
const _toolAvailability = new Map();
const _toolWarnings = new Set();

const run = (cmd, cmdArgs, options = {}) => {
  const result = spawnSync(cmd, cmdArgs, {
    cwd: ROOT,
    encoding: 'utf8',
    stdio: options.capture ? 'pipe' : 'inherit',
    env: process.env,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(options.label || `${cmd} ${cmdArgs.join(' ')}`);
  }
  return result;
};

const hasTool = (cmd) => {
  if (_toolAvailability.has(cmd)) return _toolAvailability.get(cmd);
  const result = spawnSync(cmd, ['-version'], {
    cwd: ROOT,
    encoding: 'utf8',
    stdio: 'ignore',
    env: process.env,
  });
  const available = !result.error;
  _toolAvailability.set(cmd, available);
  return available;
};

const ffprobeDurationMs = (absPath) => {
  if (!hasTool('ffprobe')) {
    if (!_toolWarnings.has('ffprobe')) {
      _toolWarnings.add('ffprobe');
      warn('ffprobe is unavailable; skipping duration checks and relying on file-size checks only.');
    }
    return null;
  }
  const result = run(
    'ffprobe',
    ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', absPath],
    { capture: true, label: `ffprobe ${absPath}` }
  );
  const duration = parseFloat((result.stdout || '').trim());
  return Number.isFinite(duration) ? Math.round(duration * 1000) : null;
};

const detectSpeechBounds = (absPath) => {
  const result = spawnSync(
    'ffmpeg',
    ['-v', 'error', '-i', absPath, '-f', 'f32le', '-ac', '1', '-ar', '16000', 'pipe:1'],
    { cwd: ROOT, encoding: null, stdio: ['ignore', 'pipe', 'pipe'], env: process.env, maxBuffer: 128 * 1024 * 1024 }
  );
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`ffmpeg decode ${absPath}`);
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
};

const normalizeFile = (absPath) => {
  if (!hasTool('ffmpeg')) {
    throw new Error('ffmpeg is required for normalization but is not installed.');
  }
  const tempPath = `${absPath}.normalized.mp3`;
  const isSpeechRecording = /\/(words|sentences)\//.test(absPath);
  try {
    const speechBounds = isSpeechRecording ? detectSpeechBounds(absPath) : null;
    run('ffmpeg', [
      '-y',
      '-i', absPath,
      ...(speechBounds ? ['-ss', speechBounds.trimStartSec.toFixed(3), '-t', speechBounds.trimDurationSec.toFixed(3)] : []),
      '-vn',
      '-ar', '44100',
      '-ac', '1',
      '-af',
      isSpeechRecording
        ? 'loudnorm=I=-18:TP=-1.5:LRA=11,apad=pad_dur=0.12'
        : 'loudnorm=I=-18:TP=-1.5:LRA=11',
      '-codec:a', 'libmp3lame',
      '-b:a', '128k',
      tempPath,
    ], { label: `ffmpeg normalize ${absPath}` });
    renameSync(tempPath, absPath);
  } finally {
    rmSync(tempPath, { force: true });
  }
};

const chunk = (items, size) => {
  const groups = [];
  for (let i = 0; i < items.length; i += size) groups.push(items.slice(i, i + size));
  return groups;
};

const unique = (items) => [...new Set(items)];

const warn = (message) => console.warn(`WARNING: ${message}`);

const loadJson = (relPath) => JSON.parse(readFileSync(resolve(ROOT, relPath), 'utf8'));

const loadEnemyCries = async () => [];

const describeRefs = (refs) => unique(refs.map(ref => ref.label)).slice(0, 4).join(', ');

const collectIssues = async () => {
  if (!existsSync(MANIFEST_PATH)) {
    throw new Error(`Missing manifest: ${MANIFEST_PATH}`);
  }

  const manifest = loadJson('public/audio/manifest.json');
  const vocab = loadJson('src/hsk-vocabulary.json')
    .filter(entry => !hskFilter || hskFilter.has(entry.hsk));
  const sentenceMap = loadJson('src/example-sentences.json');
  const cries = await loadEnemyCries();

  const issues = [];
  const referenced = new Map();

  const addRef = (relPath, category, ref) => {
    const key = `${category}:${relPath}`;
    if (!referenced.has(key)) referenced.set(key, { relPath, category, refs: [] });
    referenced.get(key).refs.push(ref);
  };

  for (const entry of vocab) {
    const readingPath = manifest.readings?.[entry.id];
    const wordPath = manifest.words?.[entry.hanzi];
    if (readingPath) {
      addRef(readingPath, 'reading', { label: `${entry.id} (${entry.pinyin})`, text: entry.hanzi, id: entry.id });
      continue;
    }
    if (wordPath) {
      addRef(wordPath, 'word', { label: `${entry.hanzi} (${entry.pinyin})`, text: entry.hanzi, id: entry.id });
      continue;
    }
    issues.push({
      type: 'missing-word',
      key: entry.id,
      text: entry.hanzi,
      id: entry.id,
      hsk: entry.hsk,
      detail: `No recording mapped for ${entry.id} (${entry.pinyin})`,
    });
  }

  for (const cry of cries) {
    const cryPath = manifest.cries?.[cry];
    if (!cryPath) {
      issues.push({
        type: 'missing-cry',
        key: cry,
        text: cry,
        detail: `No battle cry recording mapped for ${cry}`,
      });
      continue;
    }
    addRef(cryPath, 'cry', { label: cry, text: cry, id: cry });
  }

  for (const entry of vocab) {
    const sentences = sentenceMap[entry.id] || sentenceMap[entry.hanzi] || [];
    for (const sentence of sentences) {
      const sentencePath = manifest.sentences?.[sentence.zh];
      if (!sentencePath) {
        issues.push({
          type: 'missing-sentence',
          key: `${entry.id}:${sentence.zh}`,
          text: sentence.zh,
          id: entry.id,
          hsk: entry.hsk,
          detail: `No sentence recording mapped for ${entry.id}: ${sentence.zh}`,
        });
        continue;
      }
      addRef(sentencePath, 'sentence', {
        label: `${entry.id}: ${sentence.zh}`,
        text: sentence.zh,
        id: entry.id,
      });
    }
  }

  for (const { relPath, category, refs } of referenced.values()) {
    const absPath = resolve(AUDIO_ROOT, relPath);
    if (!existsSync(absPath)) {
      issues.push({
        type: `missing-file-${category}`,
        key: `${category}:${relPath}`,
        text: refs[0]?.text || relPath,
        relPath,
        refs,
        detail: `Manifest points to missing file ${relPath} for ${describeRefs(refs)}`,
      });
      continue;
    }

    const sizeBytes = statSync(absPath).size;
    const probeThreshold = category === 'cry'
      ? probeCryBytes
      : category === 'reading'
        ? probeReadingBytes
        : category === 'sentence'
          ? probeSentenceBytes
          : probeWordBytes;
    const durationMs = sizeBytes <= probeThreshold ? ffprobeDurationMs(absPath) : null;
    const minDuration = category === 'cry'
      ? minCryMs
      : category === 'reading'
        ? minReadingMs
        : category === 'sentence'
          ? minSentenceMs
          : minWordMs;
    if (sizeBytes < minBytes || (durationMs !== null && durationMs < minDuration)) {
      issues.push({
        type: `bad-file-${category}`,
        key: `${category}:${relPath}`,
        text: refs[0]?.text || relPath,
        relPath,
        refs,
        sizeBytes,
        durationMs,
        minDuration,
        detail: `${relPath} is suspicious (${sizeBytes} bytes${durationMs !== null ? `, ${durationMs} ms` : ''}) for ${describeRefs(refs)}`,
      });
    }
  }

  return { manifest, issues };
};

const repairIssues = async (issues) => {
  const wordTexts = unique(issues
    .filter(issue => issue.type === 'missing-word' || issue.type === 'missing-file-word' || issue.type === 'bad-file-word')
    .map(issue => issue.text));
  const cryTexts = unique(issues
    .filter(issue => issue.type === 'missing-cry' || issue.type === 'missing-file-cry' || issue.type === 'bad-file-cry')
    .map(issue => issue.text));
  const sentenceTexts = unique(issues
    .filter(issue => issue.type === 'missing-sentence' || issue.type === 'missing-file-sentence' || issue.type === 'bad-file-sentence')
    .map(issue => issue.text));
  const repairReadings = issues.some(issue => issue.type === 'missing-file-reading' || issue.type === 'bad-file-reading');

  if (wordTexts.length === 0 && cryTexts.length === 0 && sentenceTexts.length === 0 && !repairReadings) return [];
  if (!process.env.ELEVENLABS_API_KEY) {
    throw new Error('ELEVENLABS_API_KEY is required for --repair');
  }

  const touched = [];
  const runGenerate = (extraArgs, label) => {
    console.log(`\n${label}`);
    run(process.execPath, [GENERATE_SCRIPT, ...extraArgs], { label });
  };

  for (const group of chunk(wordTexts, chunkSize)) {
    runGenerate(['--fix', group.join(',')], `Generating ${group.length} missing or broken word recording(s)...`);
  }

  for (const group of chunk(cryTexts, chunkSize)) {
    runGenerate(['--fix-cries', group.join(',')], `Generating ${group.length} missing or broken battle cry recording(s)...`);
  }

  for (const group of chunk(sentenceTexts, chunkSize)) {
    runGenerate(['--fix-sentences', group.join(',')], `Generating ${group.length} missing or broken sentence recording(s)...`);
  }

  if (repairReadings) {
    runGenerate(['--fix-readings'], 'Regenerating reading-specific recordings...');
  }

  const manifest = loadJson('public/audio/manifest.json');
  for (const text of wordTexts) {
    if (manifest.words?.[text]) touched.push(resolve(AUDIO_ROOT, manifest.words[text]));
  }
  for (const text of cryTexts) {
    if (manifest.cries?.[text]) touched.push(resolve(AUDIO_ROOT, manifest.cries[text]));
  }
  for (const text of sentenceTexts) {
    if (manifest.sentences?.[text]) touched.push(resolve(AUDIO_ROOT, manifest.sentences[text]));
  }
  if (repairReadings) {
    Object.values(manifest.readings || {}).forEach(relPath => touched.push(resolve(AUDIO_ROOT, relPath)));
  }

  return unique(touched);
};

const printIssues = (issues) => {
  console.log(`\nAudio audit found ${issues.length} issue(s):`);
  issues.slice(0, 50).forEach(issue => {
    warn(issue.detail);
  });
  if (issues.length > 50) {
    warn(`...and ${issues.length - 50} more issue(s)`);
  }
};

const isSentenceOnlyIssue = (issue) => (
  issue.type === 'missing-sentence'
  || issue.type === 'missing-file-sentence'
  || issue.type === 'bad-file-sentence'
);

async function main() {
  let { manifest, issues } = await collectIssues();
  if (issues.length === 0) {
    console.log('Audio audit passed: all required recordings are present and healthy.');
    if (Object.keys(manifest.sentences || {}).length === 0) {
      warn('No bundled sentence recordings were found in manifest.json. Example-sentence playback will be silent.');
    }
    return;
  }

  printIssues(issues);

  if (repair) {
    const normalizedPaths = await repairIssues(issues);
    if (normalize && normalizedPaths.length > 0) {
      console.log(`\nNormalizing ${normalizedPaths.length} repaired file(s)...`);
      normalizedPaths.forEach(normalizeFile);
    }
    ({ issues } = await collectIssues());
    if (issues.length === 0) {
      console.log('\nAudio repair completed successfully.');
      return;
    }
    printIssues(issues);
  }

  const blockingIssues = issues.filter(issue => !isSentenceOnlyIssue(issue));
  if (blockingIssues.length === 0) {
    console.log('\nAudio audit completed with sentence-audio warnings only. Build may continue.');
    return;
  }

  process.exitCode = 1;
}

main().catch(err => {
  console.error(`Audio audit failed: ${err.message}`);
  process.exit(1);
});
