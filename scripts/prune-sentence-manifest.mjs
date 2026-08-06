#!/usr/bin/env node
/**
 * prune-sentence-manifest.mjs — Drop sentence manifest entries that cannot be
 * trusted for exact-text playback:
 *   - orphan keys (zh no longer in example-sentences.json)
 *   - missing files
 *   - tiny / empty files
 *
 * Exact-key matching is the text↔audio guarantee; orphans would never be
 * looked up for new text, but they bloat the shipped manifest and confuse audits.
 *
 * Usage:
 *   node scripts/prune-sentence-manifest.mjs
 *   node scripts/prune-sentence-manifest.mjs --dry-run
 */
import { readFileSync, writeFileSync, existsSync, statSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const MANIFEST = resolve(ROOT, 'public/audio/manifest.json');
const SENTENCES = resolve(ROOT, 'src/example-sentences.json');
const MIN_BYTES = 1500;
const dryRun = process.argv.includes('--dry-run');

function collectBankZh(map) {
  const zhSet = new Set();
  if (Array.isArray(map)) {
    for (const row of map) if (row?.zh) zhSet.add(row.zh);
    return zhSet;
  }
  for (const v of Object.values(map)) {
    const list = Array.isArray(v) ? v : (v?.examples || v?.sentences || []);
    for (const s of list) {
      const zh = typeof s === 'string' ? s : s?.zh;
      if (zh) zhSet.add(zh);
    }
  }
  return zhSet;
}

const bank = collectBankZh(JSON.parse(readFileSync(SENTENCES, 'utf8')));
const manifest = JSON.parse(readFileSync(MANIFEST, 'utf8'));
const before = { ...(manifest.sentences || {}) };
const kept = {};
let orphan = 0, missing = 0, tiny = 0;

for (const [zh, rel] of Object.entries(before)) {
  if (!bank.has(zh)) { orphan++; continue; }
  const abs = resolve(ROOT, 'public/audio', rel);
  if (!existsSync(abs)) { missing++; continue; }
  if (statSync(abs).size < MIN_BYTES) { tiny++; continue; }
  kept[zh] = rel;
}

manifest.sentences = kept;

console.log(JSON.stringify({
  before: Object.keys(before).length,
  after: Object.keys(kept).length,
  removedOrphan: orphan,
  removedMissingFile: missing,
  removedTiny: tiny,
  dryRun,
}, null, 2));

if (!dryRun) {
  writeFileSync(MANIFEST, JSON.stringify(manifest), 'utf8');
  console.log(`Wrote ${MANIFEST}`);
}
