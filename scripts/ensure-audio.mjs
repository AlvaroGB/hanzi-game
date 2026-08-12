#!/usr/bin/env node

import { existsSync, readFileSync, renameSync, rmSync, statSync } from 'fs';
import { spawnSync } from 'child_process';
import { dirname, resolve } from 'path';
import { fileURLToPath } from 'url';
import { postprocessSpeechFile } from './audio-postprocess.mjs';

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

const normalizeFile = (absPath) => {
  if (!hasTool('ffmpeg')) {
    throw new Error('ffmpeg is required for normalization but is not installed.');
  }
  const tempPath = `${absPath}.normalized.mp3`;
  const isSpeechRecording = /\/(words|sentences)\//.test(absPath);
  try {
    if (isSpeechRecording) {
      postprocessSpeechFile(absPath);
      return;
    }
    run('ffmpeg', [
      '-y',
      '-i', absPath,
      '-vn',
      '-ar', '44100',
      '-ac', '1',
      '-af', 'loudnorm=I=-18:TP=-1.5:LRA=11',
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

// A *missing* recording never blocks the build: the app falls back to on-device /
// Grok TTS wherever no file exists (project scope allows this), and vocab is added
// faster than audio is generated — so a new word shipping ahead of its recording is
// expected, not a failure. We only HARD-fail for recordings that EXIST but are
// broken (corrupt / too-short), which TTS can't paper over. Sentence audio was
// already fully tolerated; this extends the same tolerance to missing word/reading
// recordings, which previously blocked every deploy that added a word ahead of its
// audio (e.g. the Tea House conversational vocab).
const TOLERATED_TYPES = new Set([
  'missing-word', 'missing-file-word',
  'missing-reading', 'missing-file-reading',
  'missing-sentence', 'missing-file-sentence', 'bad-file-sentence',
]);
const isBlockingIssue = (issue) => !TOLERATED_TYPES.has(issue.type);

const summarizeIssueTypes = (issues) => {
  const counts = new Map();
  for (const issue of issues) counts.set(issue.type, (counts.get(issue.type) || 0) + 1);
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([type, count]) => `${type}: ${count}`)
    .join(', ');
};

const printIssues = (issues) => {
  const blockingIssues = issues.filter(isBlockingIssue);
  const toleratedIssues = issues.filter(issue => !isBlockingIssue(issue));

  console.log(`\nAudio audit found ${issues.length} issue(s): ${blockingIssues.length} blocking, ${toleratedIssues.length} tolerated.`);
  blockingIssues.slice(0, 50).forEach(issue => {
    warn(issue.detail);
  });
  if (blockingIssues.length > 50) {
    warn(`...and ${blockingIssues.length - 50} more blocking issue(s)`);
  }
  if (toleratedIssues.length > 0) {
    warn(`Tolerated missing-recording summary — ${summarizeIssueTypes(toleratedIssues)}.`);
  }
};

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

  const blockingIssues = issues.filter(isBlockingIssue);
  if (blockingIssues.length === 0) {
    console.log('\nAudio audit completed with missing-recording warnings only (TTS fallback covers them). Build may continue.');
    return;
  }

  console.error(`\n${blockingIssues.length} broken recording(s) must be fixed (these exist but are corrupt/too-short):`);
  blockingIssues.forEach(issue => warn(issue.detail));
  process.exitCode = 1;
}

main().catch(err => {
  console.error(`Audio audit failed: ${err.message}`);
  process.exit(1);
});
