#!/usr/bin/env node
/**
 * normalize-sentence-audio.mjs — Re-run the shared speech post-process on bundled speech recordings.
 *
 * Requires: ffmpeg (install via `brew install ffmpeg` on macOS)
 *
 * Usage:
 *   node scripts/normalize-sentence-audio.mjs [--dry-run] [--check-only] [--kind words|sentences|all]
 *
 * Options:
 *   --dry-run      Show what would be post-processed without doing it
 *   --check-only   Analyze loudness of all files and report outliers (no changes)
 *   --kind         Target `words`, `sentences`, or `all` bundled speech recordings (default: all)
 */

import { readdirSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { execSync } from 'child_process';
import { postprocessSpeechFile } from './audio-postprocess.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const SPEECH_DIRS = {
  words: resolve(ROOT, 'public/audio/words'),
  sentences: resolve(ROOT, 'public/audio/sentences'),
};

const args = process.argv.slice(2);
const flagValue = (flag) => {
  const idx = args.indexOf(flag);
  return idx >= 0 ? args[idx + 1] : null;
};
const dryRun = args.includes('--dry-run');
const checkOnly = args.includes('--check-only');
const kind = flagValue('--kind') || 'all';

if (!['words', 'sentences', 'all'].includes(kind)) {
  console.error(`Error: unsupported --kind "${kind}". Use words, sentences, or all.`);
  process.exit(1);
}

// Verify ffmpeg is available
try {
  execSync('ffmpeg -version', { stdio: 'pipe' });
} catch (_) {
  console.error('Error: ffmpeg is required. Install with: brew install ffmpeg');
  process.exit(1);
}

const targets = kind === 'all'
  ? Object.entries(SPEECH_DIRS)
  : [[kind, SPEECH_DIRS[kind]]];

const files = targets.flatMap(([targetKind, targetDir]) =>
  readdirSync(targetDir)
    .filter((file) => file.endsWith('.mp3'))
    .sort()
    .map((file) => ({
      kind: targetKind,
      name: file,
      filePath: resolve(targetDir, file),
    }))
);

console.log(`Found ${files.length} bundled speech recording(s) for kind=${kind}\n`);

if (files.length === 0) {
  console.log('No files to process.');
  process.exit(0);
}

// ── Loudness analysis ──────────────────────────────────────────────────────
function analyzeLoudness(filePath) {
  try {
    const output = execSync(
      `ffmpeg -i "${filePath}" -af loudnorm=I=-18:TP=-1.5:LRA=11:print_format=json -f null - 2>&1`,
      { encoding: 'utf-8', stdio: ['pipe', 'pipe', 'pipe'] }
    );
    const jsonMatch = output.match(/\{[\s\S]*"input_i"[\s\S]*\}/);
    if (!jsonMatch) return null;
    const data = JSON.parse(jsonMatch[0]);
    return {
      inputI: parseFloat(data.input_i),
      inputTp: parseFloat(data.input_tp),
      inputLra: parseFloat(data.input_lra),
    };
  } catch (_) {
    return null;
  }
}

function normalizeFile(filePath) {
  try {
    postprocessSpeechFile(filePath);
    return true;
  } catch (_) {
    return false;
  }
}

// ── Check mode: analyze all files ──────────────────────────────────────────
if (checkOnly) {
  console.log('Analyzing loudness (this may take a while)...\n');
  const TARGET_LUFS = -18;
  const TOLERANCE = 3;
  let analyzed = 0;
  let outliers = 0;
  let errors = 0;
  const outlierList = [];

  for (const file of files) {
    const result = analyzeLoudness(file.filePath);
    analyzed += 1;

    if (!result) {
      errors += 1;
      console.error(`  ✗ [${file.kind}] ${file.name} — analysis failed`);
      continue;
    }

    const diff = Math.abs(result.inputI - TARGET_LUFS);
    if (diff > TOLERANCE) {
      outliers += 1;
      outlierList.push({ ...file, ...result, diff });
    }

    if (analyzed % 50 === 0) {
      process.stdout.write(`  Analyzed ${analyzed}/${files.length}...\r`);
    }
  }

  console.log(`\n${'─'.repeat(55)}`);
  console.log(`Analyzed: ${analyzed}, Outliers (>${TOLERANCE}dB off target): ${outliers}, Errors: ${errors}`);
  if (outlierList.length > 0) {
    console.log('\nOutliers (sorted by deviation):');
    outlierList.sort((a, b) => b.diff - a.diff);
    for (const outlier of outlierList.slice(0, 30)) {
      console.log(`  [${outlier.kind}] ${outlier.name}  LUFS: ${outlier.inputI.toFixed(1)}  (${outlier.inputI >= TARGET_LUFS ? '+' : ''}${(outlier.inputI - TARGET_LUFS).toFixed(1)}dB off)  TP: ${outlier.inputTp.toFixed(1)}`);
    }
    if (outlierList.length > 30) console.log(`  ... and ${outlierList.length - 30} more`);
  } else {
    console.log('\nAll files within tolerance. No normalization needed.');
  }
  process.exit(0);
}

// ── Normalize mode ─────────────────────────────────────────────────────────
console.log(`${dryRun ? '[DRY RUN] ' : ''}Re-running shared speech post-process on ${files.length} bundled recording(s)...\n`);

let done = 0;
let errors = 0;
const startTime = Date.now();

for (const file of files) {
  if (dryRun) {
    console.log(`  Would post-process [${file.kind}]: ${file.name}`);
    done += 1;
    continue;
  }

  const ok = normalizeFile(file.filePath);
  if (ok) {
    done += 1;
  } else {
    errors += 1;
    console.error(`  ✗ [${file.kind}] ${file.name} — post-process failed`);
  }

  if (done % 25 === 0) {
    const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
    const eta = done < files.length
      ? ((Date.now() - startTime) / Math.max(1, done) * (files.length - done) / 1000 / 60).toFixed(1)
      : '0';
    console.log(`  ✓ ${done}/${files.length}  [${elapsed}s, ETA ${eta}m]`);
  }
}

const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
console.log(`\n${'─'.repeat(55)}`);
console.log(`Done! ${done} processed, ${errors} errors, in ${elapsed}s`);
