#!/usr/bin/env node

import { readFileSync } from 'fs';
import { spawnSync } from 'child_process';
import { dirname, resolve } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');

const args = process.argv.slice(2);
const getFlag = (flag) => {
  const idx = args.indexOf(flag);
  return idx >= 0 ? args[idx + 1] : null;
};
const limit = Number(getFlag('--limit') || 12);
const hsk = getFlag('--hsk') || '0,1';
const kind = getFlag('--kind') || 'all';
const json = args.includes('--json');

const loadJson = (relPath) => JSON.parse(readFileSync(resolve(ROOT, relPath), 'utf8'));

const runNodeJson = (script, extraArgs = []) => {
  const result = spawnSync(process.execPath, [resolve(ROOT, script), ...extraArgs, '--json'], {
    cwd: ROOT,
    encoding: 'utf8',
    stdio: 'pipe',
    env: process.env,
    maxBuffer: 128 * 1024 * 1024,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${script} failed: ${(result.stderr || result.stdout).slice(0, 400)}`);
  return JSON.parse(result.stdout);
};

const ffprobeDurationMs = (absPath) => {
  const result = spawnSync(
    'ffprobe',
    ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', absPath],
    { cwd: ROOT, encoding: 'utf8', stdio: 'pipe', env: process.env }
  );
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`ffprobe failed for ${absPath}`);
  const duration = Number.parseFloat((result.stdout || '').trim());
  return Number.isFinite(duration) ? Math.round(duration * 1000) : null;
};

const countPinyinTokens = (pinyin) => {
  if (!pinyin) return 0;
  return String(pinyin)
    .split(/\s+/)
    .map((token) => token.replace(/[^A-Za-z\u00C0-\u017FüÜvV]/g, ''))
    .filter(Boolean)
    .length;
};

const countHanziUnits = (text) => (String(text).match(/[\u3400-\u9FFF]/g) || []).length;

const median = (values) => {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
};

const buildDurationCandidates = () => {
  const manifest = loadJson('public/audio/manifest.json');
  const sentenceMap = loadJson('src/example-sentences.json');
  const vocab = loadJson('src/hsk-vocabulary.json')
    .filter((entry) => hsk.split(',').includes(String(entry.hsk)));

  const records = [];

  if (kind !== 'sentences') {
    const seen = new Set();
    for (const entry of vocab) {
      const relPath = manifest.readings?.[entry.id] || manifest.words?.[entry.hanzi];
      if (!relPath || seen.has(`word:${relPath}`)) continue;
      seen.add(`word:${relPath}`);
      records.push({
        kind: 'word',
        label: `${entry.id} (${entry.pinyin})`,
        text: entry.hanzi,
        relPath,
        syllables: Math.max(countHanziUnits(entry.hanzi), countPinyinTokens(entry.pinyin)),
      });
    }
  }

  if (kind !== 'words') {
    const seen = new Set();
    for (const entry of vocab) {
      const sentences = sentenceMap[entry.id] || sentenceMap[entry.hanzi] || [];
      for (const sentence of sentences) {
        const relPath = manifest.sentences?.[sentence.zh];
        if (!relPath || seen.has(`sentence:${relPath}`)) continue;
        seen.add(`sentence:${relPath}`);
        records.push({
          kind: 'sentence',
          label: sentence.zh,
          text: sentence.zh,
          relPath,
          syllables: Math.max(countHanziUnits(sentence.zh), countPinyinTokens(sentence.py || sentence.pinyin || '')),
        });
      }
    }
  }

  const enriched = records
    .map((record) => {
      const durationMs = ffprobeDurationMs(resolve(ROOT, 'public/audio', record.relPath));
      return durationMs && record.syllables > 0
        ? { ...record, durationMs, msPerSyllable: durationMs / record.syllables }
        : null;
    })
    .filter(Boolean);

  const mediansByKind = new Map();
  for (const targetKind of ['word', 'sentence']) {
    const values = enriched.filter((item) => item.kind === targetKind).map((item) => item.msPerSyllable);
    mediansByKind.set(targetKind, median(values));
  }

  return enriched
    .map((item) => ({
      ...item,
      medianMsPerSyllable: mediansByKind.get(item.kind) || 0,
      ratio: item.msPerSyllable / Math.max(1, mediansByKind.get(item.kind) || 1),
    }))
    .filter((item) => item.ratio <= 0.62)
    .sort((a, b) => a.ratio - b.ratio || a.msPerSyllable - b.msPerSyllable)
    .slice(0, limit)
    .map((item) => ({
      kind: item.kind,
      label: item.label,
      relPath: item.relPath,
      syllables: item.syllables,
      durationMs: item.durationMs,
      msPerSyllable: Number(item.msPerSyllable.toFixed(1)),
      medianMsPerSyllable: Number(item.medianMsPerSyllable.toFixed(1)),
      ratio: Number(item.ratio.toFixed(3)),
    }));
};

const onset = runNodeJson('scripts/audit-audio-onsets.mjs', ['--hsk', hsk, '--kind', kind, '--limit', String(limit)]);
const boundaries = runNodeJson('scripts/audit-audio-boundaries.mjs', ['--hsk', hsk, '--kind', kind, '--limit', String(limit)]);
const duration = buildDurationCandidates();

const payload = {
  filter: { hsk, kind, limit },
  onset: {
    words: onset.words || [],
    sentences: onset.sentences || [],
  },
  boundaries: boundaries,
  duration,
};

if (json) {
  console.log(JSON.stringify(payload, null, 2));
  process.exit(0);
}

console.log(`Audio QA suite for HSK ${hsk}`);
console.log(`Kind: ${kind}`);
console.log('');

const printRows = (title, rows, formatRow) => {
  console.log(`${title}: ${rows.length}`);
  if (!rows.length) {
    console.log('  none');
    console.log('');
    return;
  }
  rows.slice(0, limit).forEach((row, index) => {
    console.log(`  ${index + 1}. ${formatRow(row)}`);
  });
  console.log('');
};

printRows('Clipped-start candidates', [...payload.onset.words, ...payload.onset.sentences], (row) =>
  `${row.refs?.[0] || row.label} -> ${row.relPath}  (score ${row.score}, onset ${row.onsetMs}ms)`
);
printRows('Clipped-end candidates', payload.boundaries.hardEnd || [], (row) =>
  `${row.refs?.[0] || row.label} -> ${row.relPath}  (score ${row.score}, endPad ${row.endPadMs}ms, tail ${row.tailSpeechRatio})`
);
printRows('Noise / tap candidates', [...(payload.boundaries.noisy || []), ...(payload.boundaries.taps || [])].slice(0, limit), (row) =>
  `${row.refs?.[0] || row.label} -> ${row.relPath}  (score ${row.score}, noise ${row.noiseRatio}, transient ${row.tailTransientRatio})`
);
printRows('Too-short-for-syllable-count candidates', payload.duration, (row) =>
  `${row.label} -> ${row.relPath}  (${row.durationMs}ms / ${row.syllables} syllables, ${row.msPerSyllable}ms per syllable, median ${row.medianMsPerSyllable})`
);
