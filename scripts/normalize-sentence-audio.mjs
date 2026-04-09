#!/usr/bin/env node
/**
 * normalize-sentence-audio.mjs — Loudness-normalize all sentence audio files (EBU R128, -16 LUFS).
 *
 * Requires: ffmpeg (install via `brew install ffmpeg` on macOS)
 *
 * Usage:
 *   node scripts/normalize-sentence-audio.mjs [--dry-run] [--check-only]
 *
 * Options:
 *   --dry-run      Show what would be normalized without doing it
 *   --check-only   Analyze loudness of all files and report outliers (no changes)
 */

import { readdirSync, existsSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { execSync } from 'child_process';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const SENT_DIR = resolve(ROOT, 'public/audio/sentences');

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const checkOnly = args.includes('--check-only');

// Verify ffmpeg is available
try {
  execSync('ffmpeg -version', { stdio: 'pipe' });
} catch (_) {
  console.error('Error: ffmpeg is required. Install with: brew install ffmpeg');
  process.exit(1);
}

// Get all MP3 files
const files = readdirSync(SENT_DIR).filter(f => f.endsWith('.mp3')).sort();
console.log(`Found ${files.length} sentence audio files in ${SENT_DIR}\n`);

if (files.length === 0) {
  console.log('No files to process.');
  process.exit(0);
}

// ── Loudness analysis ──────────────────────────────────────────────────────
function analyzeLoudness(filePath) {
  try {
    const output = execSync(
      `ffmpeg -i "${filePath}" -af loudnorm=I=-16:TP=-1.5:LRA=11:print_format=json -f null - 2>&1`,
      { encoding: 'utf-8', stdio: ['pipe', 'pipe', 'pipe'] }
    );
    // Extract the JSON block from ffmpeg output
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
  const tmpPath = filePath.replace('.mp3', '_norm.mp3');
  try {
    execSync(
      `ffmpeg -y -i "${filePath}" -af loudnorm=I=-16:TP=-1.5:LRA=11 -ar 44100 -b:a 128k "${tmpPath}" 2>/dev/null`,
      { stdio: 'pipe' }
    );
    execSync(`mv "${tmpPath}" "${filePath}"`, { stdio: 'pipe' });
    return true;
  } catch (_) {
    // Clean up temp file if it exists
    try { execSync(`rm -f "${tmpPath}"`, { stdio: 'pipe' }); } catch (__) {}
    return false;
  }
}

// ── Check mode: analyze all files ──────────────────────────────────────────
if (checkOnly) {
  console.log('Analyzing loudness (this may take a while)...\n');
  const TARGET_LUFS = -16;
  const TOLERANCE = 3; // dB tolerance — flag anything outside ±3 LUFS of target
  let analyzed = 0, outliers = 0, errors = 0;
  const outlierList = [];

  for (const file of files) {
    const filePath = resolve(SENT_DIR, file);
    const result = analyzeLoudness(filePath);
    analyzed++;

    if (!result) {
      errors++;
      console.error(`  ✗ ${file} — analysis failed`);
      continue;
    }

    const diff = Math.abs(result.inputI - TARGET_LUFS);
    if (diff > TOLERANCE) {
      outliers++;
      outlierList.push({ file, ...result, diff });
    }

    if (analyzed % 50 === 0) {
      process.stdout.write(`  Analyzed ${analyzed}/${files.length}...\r`);
    }
  }

  console.log(`\n${'─'.repeat(55)}`);
  console.log(`Analyzed: ${analyzed}, Outliers (>${TOLERANCE}dB off target): ${outliers}, Errors: ${errors}`);
  if (outlierList.length > 0) {
    console.log(`\nOutliers (sorted by deviation):`);
    outlierList.sort((a, b) => b.diff - a.diff);
    for (const o of outlierList.slice(0, 30)) {
      console.log(`  ${o.file}  LUFS: ${o.inputI.toFixed(1)}  (${o.diff > 0 ? '+' : ''}${(o.inputI - TARGET_LUFS).toFixed(1)}dB off)  TP: ${o.inputTp.toFixed(1)}`);
    }
    if (outlierList.length > 30) console.log(`  ... and ${outlierList.length - 30} more`);
  } else {
    console.log('\nAll files within tolerance. No normalization needed.');
  }
  process.exit(0);
}

// ── Normalize mode ─────────────────────────────────────────────────────────
console.log(`${dryRun ? '[DRY RUN] ' : ''}Normalizing ${files.length} files to -16 LUFS...\n`);

let done = 0, errors = 0;
const startTime = Date.now();

for (const file of files) {
  const filePath = resolve(SENT_DIR, file);

  if (dryRun) {
    console.log(`  Would normalize: ${file}`);
    done++;
    continue;
  }

  const ok = normalizeFile(filePath);
  if (ok) {
    done++;
  } else {
    errors++;
    console.error(`  ✗ ${file} — normalization failed`);
  }

  if (done % 25 === 0) {
    const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
    const eta = done < files.length
      ? ((Date.now() - startTime) / done * (files.length - done) / 1000 / 60).toFixed(1)
      : '0';
    console.log(`  ✓ ${done}/${files.length}  [${elapsed}s, ETA ${eta}m]`);
  }
}

const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
console.log(`\n${'─'.repeat(55)}`);
console.log(`Done! ${done} normalized, ${errors} errors, in ${elapsed}s`);
