#!/usr/bin/env node

import { existsSync, readFileSync } from 'fs';
import { spawnSync } from 'child_process';
import { dirname, resolve } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const AUDIO_ROOT = resolve(ROOT, 'public/audio');

const args = process.argv.slice(2);
const getFlag = (flag) => {
  const idx = args.indexOf(flag);
  return idx >= 0 ? args[idx + 1] : null;
};

const kind = getFlag('--kind') || 'all';
const limit = Number(getFlag('--limit') || 20);
const json = args.includes('--json');
const hskRaw = getFlag('--hsk');
const hskFilter = hskRaw
  ? new Set(hskRaw.split(',').map((item) => Number(item.trim())).filter(Number.isFinite))
  : null;

const loadJson = (relPath) => JSON.parse(readFileSync(resolve(ROOT, relPath), 'utf8'));

const decodeAudio = (absPath) => {
  const result = spawnSync(
    'ffmpeg',
    ['-v', 'error', '-i', absPath, '-f', 'f32le', '-ac', '1', '-ar', '16000', 'pipe:1'],
    { encoding: null, maxBuffer: 128 * 1024 * 1024 }
  );

  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`ffmpeg failed for ${absPath}`);

  return new Float32Array(
    result.stdout.buffer,
    result.stdout.byteOffset,
    Math.floor(result.stdout.byteLength / 4)
  );
};

const median = (values) => {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
};

const analyzeSamples = (samples) => {
  const sampleRate = 16000;
  const frameSize = 80; // 5 ms
  const frameCount = Math.ceil(samples.length / frameSize);
  const rmsFrames = new Array(frameCount);
  const peakFrames = new Array(frameCount);
  let maxRms = 0;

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
    }

    const rms = Math.sqrt(sumSquares / Math.max(1, end - start));
    rmsFrames[frame] = rms;
    peakFrames[frame] = peak;
    if (rms > maxRms) maxRms = rms;
  }

  const threshold = Math.max(maxRms * 0.12, 0.0035);

  let onsetFrame = 0;
  while (onsetFrame < frameCount && rmsFrames[onsetFrame] < threshold) onsetFrame += 1;

  let offsetFrame = frameCount - 1;
  while (offsetFrame >= 0 && rmsFrames[offsetFrame] < threshold) offsetFrame -= 1;

  const frameWindowRms = (from, to) => {
    const safeFrom = Math.max(0, from);
    const safeTo = Math.min(frameCount, to);
    if (safeTo <= safeFrom) return 0;
    let sum = 0;
    for (let i = safeFrom; i < safeTo; i += 1) sum += rmsFrames[i] * rmsFrames[i];
    return Math.sqrt(sum / (safeTo - safeFrom));
  };

  const frameWindowPeak = (from, to) => {
    const safeFrom = Math.max(0, from);
    const safeTo = Math.min(frameCount, to);
    let peak = 0;
    for (let i = safeFrom; i < safeTo; i += 1) {
      if (peakFrames[i] > peak) peak = peakFrames[i];
    }
    return peak;
  };

  const lowFrames = rmsFrames.filter((value) => value > 0 && value < Math.max(maxRms * 0.08, 0.01));
  const noiseFloor = median(lowFrames);
  const tail30Rms = frameWindowRms(frameCount - 6, frameCount);
  const tail10Rms = frameWindowRms(frameCount - 2, frameCount);
  const tail10Peak = frameWindowPeak(frameCount - 2, frameCount);
  const endPadMs = offsetFrame >= 0 ? Math.max(0, (frameCount - 1 - offsetFrame) * 5) : Math.round((samples.length / sampleRate) * 1000);

  const noiseRatio = maxRms ? noiseFloor / maxRms : 0;
  const tailSpeechRatio = maxRms ? tail30Rms / maxRms : 0;
  const tailTransientRatio = tail30Rms ? tail10Peak / tail30Rms : 0;

  let hardEndScore = 0;
  if (endPadMs <= 5 && tailSpeechRatio >= 0.2) hardEndScore += 5;
  else if (endPadMs <= 15 && tailSpeechRatio >= 0.14) hardEndScore += 3;
  else if (endPadMs <= 25 && tailSpeechRatio >= 0.1) hardEndScore += 1;
  if (endPadMs === 0) hardEndScore += 1;

  let noiseScore = 0;
  if (noiseRatio >= 0.08) noiseScore += 4;
  else if (noiseRatio >= 0.05) noiseScore += 2;
  if (noiseFloor >= 0.015) noiseScore += 1;

  let tapScore = 0;
  if (endPadMs <= 10 && tailSpeechRatio <= 0.12 && tailTransientRatio >= 4 && tail10Peak >= 0.08) tapScore += 4;
  else if (endPadMs <= 15 && tailSpeechRatio <= 0.16 && tailTransientRatio >= 3 && tail10Peak >= 0.06) tapScore += 2;

  return {
    durationMs: Math.round((samples.length / sampleRate) * 1000),
    startPadMs: onsetFrame * 5,
    endPadMs,
    noiseFloor: Number(noiseFloor.toFixed(4)),
    noiseRatio: Number(noiseRatio.toFixed(3)),
    tail30Rms: Number(tail30Rms.toFixed(4)),
    tail10Rms: Number(tail10Rms.toFixed(4)),
    tail10Peak: Number(tail10Peak.toFixed(4)),
    tailSpeechRatio: Number(tailSpeechRatio.toFixed(3)),
    tailTransientRatio: Number(tailTransientRatio.toFixed(3)),
    hardEndScore,
    noiseScore,
    tapScore,
  };
};

const buildWordRecords = (vocab, manifest) => {
  const records = new Map();
  for (const entry of vocab) {
    const relPath = manifest.readings?.[entry.id] || manifest.words?.[entry.hanzi];
    if (!relPath) continue;
    const key = `word:${relPath}`;
    if (!records.has(key)) {
      records.set(key, { kind: 'word', relPath, refs: [] });
    }
    records.get(key).refs.push(`${entry.id} (${entry.pinyin})`);
  }
  return [...records.values()];
};

const buildSentenceRecords = (vocab, manifest, sentenceMap) => {
  const records = new Map();
  for (const entry of vocab) {
    const sentences = sentenceMap[entry.id] || sentenceMap[entry.hanzi] || [];
    for (const sentence of sentences) {
      const relPath = manifest.sentences?.[sentence.zh];
      if (!relPath) continue;
      const key = `sentence:${relPath}`;
      if (!records.has(key)) {
        records.set(key, { kind: 'sentence', relPath, refs: [] });
      }
      records.get(key).refs.push(sentence.zh);
    }
  }
  return [...records.values()];
};

const summarizeCandidates = (records, scoreKey) => records
  .filter((record) => record[scoreKey] > 0)
  .sort((a, b) => b[scoreKey] - a[scoreKey] || a.endPadMs - b.endPadMs || b.noiseRatio - a.noiseRatio)
  .slice(0, limit)
  .map((record) => ({
    kind: record.kind,
    relPath: record.relPath,
    refs: record.refs.slice(0, 3),
    durationMs: record.durationMs,
    startPadMs: record.startPadMs,
    endPadMs: record.endPadMs,
    noiseFloor: record.noiseFloor,
    noiseRatio: record.noiseRatio,
    tailSpeechRatio: record.tailSpeechRatio,
    tailTransientRatio: record.tailTransientRatio,
    score: record[scoreKey],
  }));

const main = () => {
  const manifest = loadJson('public/audio/manifest.json');
  const sentenceMap = loadJson('src/example-sentences.json');
  const vocab = loadJson('src/hsk-vocabulary.json')
    .filter((entry) => !hskFilter || hskFilter.has(entry.hsk));

  let records = [];
  if (kind === 'all' || kind === 'words') records = records.concat(buildWordRecords(vocab, manifest));
  if (kind === 'all' || kind === 'sentences') records = records.concat(buildSentenceRecords(vocab, manifest, sentenceMap));

  const analyzed = [];
  for (const record of records) {
    const absPath = resolve(AUDIO_ROOT, record.relPath);
    if (!existsSync(absPath)) continue;
    analyzed.push({
      ...record,
      ...analyzeSamples(decodeAudio(absPath)),
    });
  }

  const result = {
    scanned: analyzed.length,
    hardEnd: summarizeCandidates(analyzed, 'hardEndScore'),
    noisy: summarizeCandidates(analyzed, 'noiseScore'),
    taps: summarizeCandidates(analyzed, 'tapScore'),
  };

  if (json) {
    console.log(JSON.stringify(result, null, 2));
    return;
  }

  console.log(`Scanned ${result.scanned} audio file(s).`);

  const printSection = (title, rows) => {
    console.log(`\n${title}: ${rows.length}`);
    if (rows.length === 0) {
      console.log('  none');
      return;
    }
    rows.forEach((row, index) => {
      console.log(`  ${index + 1}. [${row.kind}] ${row.refs[0]} → ${row.relPath}`);
      console.log(`     score=${row.score} endPad=${row.endPadMs}ms noise=${row.noiseRatio} tail=${row.tailSpeechRatio} transient=${row.tailTransientRatio}`);
    });
  };

  printSection('Hard-end candidates', result.hardEnd);
  printSection('Noise-floor candidates', result.noisy);
  printSection('Tail-transient candidates', result.taps);
};

main();
