#!/usr/bin/env node

import { existsSync, readFileSync } from 'fs';
import { spawnSync } from 'child_process';
import { dirname, resolve } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const AUDIO_ROOT = resolve(ROOT, 'public/audio');
const MANIFEST_PATH = resolve(AUDIO_ROOT, 'manifest.json');

const args = process.argv.slice(2);

const getFlag = (flag) => {
  const idx = args.indexOf(flag);
  return idx >= 0 ? args[idx + 1] : null;
};

const hasFlag = (flag) => args.includes(flag);

const kind = getFlag('--kind') || 'all';
const limit = Number(getFlag('--limit') || 20);
const minScore = Number(getFlag('--min-score') || 6);
const json = hasFlag('--json');

const parseCsvSet = (value, fallback) => {
  if (!value) return new Set(fallback);
  return new Set(
    value
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean)
  );
};

const hskFilter = parseCsvSet(getFlag('--hsk') || '0,1', []);
const riskyInitials = parseCsvSet(
  getFlag('--initials'),
  ['z', 'c', 's', 'zh', 'ch', 'sh', 'j', 'q', 'x', 'f', 'h']
);

const loadJson = (relPath) => JSON.parse(readFileSync(resolve(ROOT, relPath), 'utf8'));

const normalizePinyin = (text) => text
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .replace(/ü/g, 'v')
  .replace(/Ü/g, 'v')
  .toLowerCase();

const firstInitial = (pinyin) => {
  const match = `${pinyin || ''}`.match(/[A-Za-z\u00C0-\u017FüÜvV]+/);
  if (!match) return '';
  const token = normalizePinyin(match[0]);
  if (token.startsWith('zh')) return 'zh';
  if (token.startsWith('ch')) return 'ch';
  if (token.startsWith('sh')) return 'sh';
  return token[0] || '';
};

const decodeAudio = (absPath) => {
  const result = spawnSync(
    'ffmpeg',
    ['-v', 'error', '-i', absPath, '-f', 'f32le', '-ac', '1', '-ar', '16000', 'pipe:1'],
    { encoding: null, maxBuffer: 128 * 1024 * 1024 }
  );

  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`ffmpeg failed for ${absPath}`);
  }

  return new Float32Array(
    result.stdout.buffer,
    result.stdout.byteOffset,
    Math.floor(result.stdout.byteLength / 4)
  );
};

const analyzeSamples = (samples) => {
  const sampleRate = 16000;
  const frameSize = 80; // 5 ms
  const frameCount = Math.ceil(samples.length / frameSize);
  const rmsFrames = new Array(frameCount);
  const peakFrames = new Array(frameCount);
  let globalPeak = 0;

  for (let frame = 0; frame < frameCount; frame += 1) {
    const start = frame * frameSize;
    const end = Math.min(samples.length, start + frameSize);
    let sumSquares = 0;
    let peak = 0;

    for (let i = start; i < end; i += 1) {
      const value = samples[i];
      const abs = Math.abs(value);
      sumSquares += value * value;
      if (abs > peak) peak = abs;
      if (abs > globalPeak) globalPeak = abs;
    }

    rmsFrames[frame] = Math.sqrt(sumSquares / Math.max(1, end - start));
    peakFrames[frame] = peak;
  }

  const maxRms = Math.max(...rmsFrames);
  const onsetThreshold = Math.max(maxRms * 0.12, 0.0035);
  let onsetFrame = 0;
  while (onsetFrame < frameCount && rmsFrames[onsetFrame] < onsetThreshold) onsetFrame += 1;

  const frameRms = (from, to) => {
    const safeFrom = Math.max(0, from);
    const safeTo = Math.min(frameCount, to);
    if (safeTo <= safeFrom) return 0;
    let sum = 0;
    for (let i = safeFrom; i < safeTo; i += 1) sum += rmsFrames[i] * rmsFrames[i];
    return Math.sqrt(sum / (safeTo - safeFrom));
  };

  const framePeak = (from, to) => {
    const safeFrom = Math.max(0, from);
    const safeTo = Math.min(frameCount, to);
    let peak = 0;
    for (let i = safeFrom; i < safeTo; i += 1) {
      if (peakFrames[i] > peak) peak = peakFrames[i];
    }
    return peak;
  };

  const first10Rms = frameRms(0, 2);
  const first20Rms = frameRms(0, 4);
  const later20to60Rms = frameRms(4, 12);
  const first10Peak = framePeak(0, 2);
  const peakRatio = globalPeak ? first10Peak / globalPeak : 0;
  const rmsRatio = maxRms ? first10Rms / maxRms : 0;
  const attackRatio = later20to60Rms ? first20Rms / later20to60Rms : (first20Rms > 0 ? 99 : 0);
  const onsetMs = onsetFrame * 5;

  let score = 0;
  if (onsetMs <= 5) score += 3;
  else if (onsetMs <= 15) score += 1;

  if (peakRatio >= 0.95) score += 2;
  else if (peakRatio >= 0.8) score += 1;

  if (rmsRatio >= 0.9) score += 2;
  else if (rmsRatio >= 0.75) score += 1;

  if (attackRatio >= 1.15) score += 1;

  return {
    durationMs: Math.round((samples.length / sampleRate) * 1000),
    onsetMs,
    peakRatio: Number(peakRatio.toFixed(3)),
    rmsRatio: Number(rmsRatio.toFixed(3)),
    attackRatio: Number(attackRatio.toFixed(3)),
    score,
  };
};

const buildWordRecords = (subset, manifest) => {
  const records = new Map();

  for (const entry of subset) {
    const relPath = manifest.readings?.[entry.id] || manifest.words?.[entry.hanzi];
    if (!relPath) continue;

    const key = `word:${relPath}`;
    if (!records.has(key)) {
      records.set(key, {
        kind: 'word',
        relPath,
        pinyin: entry.pinyin,
        initial: firstInitial(entry.pinyin),
        refs: [],
      });
    }

    records.get(key).refs.push(`${entry.id} (${entry.pinyin})`);
  }

  return [...records.values()];
};

const buildSentenceRecords = (subset, manifest, sentenceMap) => {
  const records = new Map();

  for (const entry of subset) {
    const sentences = sentenceMap[entry.id] || sentenceMap[entry.hanzi] || [];
    for (const sentence of sentences) {
      const relPath = manifest.sentences?.[sentence.zh];
      if (!relPath) continue;

      const key = `sentence:${relPath}`;
      if (!records.has(key)) {
        records.set(key, {
          kind: 'sentence',
          relPath,
          pinyin: sentence.py || '',
          initial: firstInitial(sentence.py || ''),
          refs: [],
        });
      }

      records.get(key).refs.push(`${entry.id}: ${sentence.zh}`);
    }
  }

  return [...records.values()];
};

const analyzeRecords = (records) => {
  const missing = [];
  const candidates = [];
  let riskyCount = 0;

  for (const record of records) {
    if (!riskyInitials.has(record.initial)) continue;
    riskyCount += 1;

    const absPath = resolve(AUDIO_ROOT, record.relPath);
    if (!existsSync(absPath)) {
      missing.push({
        kind: record.kind,
        relPath: record.relPath,
        refs: record.refs.slice(0, 3),
      });
      continue;
    }

    const metrics = analyzeSamples(decodeAudio(absPath));
    if (metrics.score < minScore) continue;
    candidates.push({
      ...record,
      ...metrics,
      refs: record.refs.slice(0, 3),
      refCount: record.refs.length,
    });
  }

  candidates.sort(
    (a, b) =>
      b.score - a.score ||
      a.onsetMs - b.onsetMs ||
      b.peakRatio - a.peakRatio ||
      b.rmsRatio - a.rmsRatio
  );

  return {
    riskyCount,
    missing,
    candidates,
  };
};

if (!existsSync(MANIFEST_PATH)) {
  console.error(`Missing manifest: ${MANIFEST_PATH}`);
  process.exit(1);
}

const manifest = loadJson('public/audio/manifest.json');
const sentenceMap = loadJson('src/example-sentences.json');
const vocab = loadJson('src/hsk-vocabulary.json').filter((entry) => hskFilter.has(String(entry.hsk)));

const wordRecords = buildWordRecords(vocab, manifest);
const sentenceRecords = buildSentenceRecords(vocab, manifest, sentenceMap);

const wordResults = kind === 'sentences' ? null : analyzeRecords(wordRecords);
const sentenceResults = kind === 'words' ? null : analyzeRecords(sentenceRecords);

const payload = {
  filter: {
    hsk: [...hskFilter],
    kind,
    minScore,
    initials: [...riskyInitials],
  },
  summary: {
    vocabEntries: vocab.length,
    wordFiles: wordRecords.length,
    sentenceFiles: sentenceRecords.length,
    riskyWordFiles: wordResults?.riskyCount ?? 0,
    riskySentenceFiles: sentenceResults?.riskyCount ?? 0,
    missingWordFiles: wordResults?.missing.length ?? 0,
    missingSentenceFiles: sentenceResults?.missing.length ?? 0,
    flaggedWordFiles: wordResults?.candidates.length ?? 0,
    flaggedSentenceFiles: sentenceResults?.candidates.length ?? 0,
  },
  words: wordResults?.candidates.slice(0, limit) ?? [],
  sentences: sentenceResults?.candidates.slice(0, limit) ?? [],
};

if (json) {
  console.log(JSON.stringify(payload, null, 2));
  process.exit(0);
}

console.log(`Audio onset audit for HSK ${[...hskFilter].join(', ')}`);
console.log(`Risky initials: ${[...riskyInitials].join(', ')}`);
console.log('');
console.log(`Vocab entries: ${payload.summary.vocabEntries}`);
console.log(`Unique word files: ${payload.summary.wordFiles}`);
console.log(`Unique sentence files: ${payload.summary.sentenceFiles}`);
console.log(`Risky word files checked: ${payload.summary.riskyWordFiles}`);
console.log(`Risky sentence files checked: ${payload.summary.riskySentenceFiles}`);
console.log(`Flagged words (score >= ${minScore}): ${payload.summary.flaggedWordFiles}`);
console.log(`Flagged sentences (score >= ${minScore}): ${payload.summary.flaggedSentenceFiles}`);

const printRows = (label, rows) => {
  if (!rows.length) return;
  console.log('');
  console.log(label);
  for (const row of rows.slice(0, limit)) {
    const refText = row.refs.join(' | ');
    console.log(
      `  score ${row.score}  onset ${row.onsetMs}ms  peak ${row.peakRatio}  rms ${row.rmsRatio}  attack ${row.attackRatio}  initial ${row.initial}  ${refText}  -> ${row.relPath}`
    );
  }
};

printRows('Word candidates', payload.words);
printRows('Sentence candidates', payload.sentences);
