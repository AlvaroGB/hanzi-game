#!/usr/bin/env node
/**
 * validate-distractors.mjs — build gate for the smart distractor bank.
 *
 * Mirrors validate-stories.mjs: mechanical checks that FAIL THE BUILD if the
 * LLM-generated semanticDistractors.json contains anything unsafe. The generator
 * already applies these guards, but this is the hard gate that runs in CI so a
 * hand-edit or a model regression can never ship a broken bank.
 *
 * Fails if any distractor:
 *   1. references a vocab id that doesn't exist (HSK 1-3),
 *   2. equals its own target id,
 *   3. is a true SYNONYM of the target (would be a correct answer — the subtle bug),
 *   4. duplicates another distractor for the same target,
 *   5. is too advanced for the target (distractor HSK > target HSK + 1 — a foil the
 *      learner cannot possibly know yet is not a fair test of the target's meaning),
 *   6. carries a confusion tag outside the fixed taxonomy, and
 *   7. leaves the target with fewer than 3 valid distractors.
 *
 * Usage: node scripts/validate-distractors.mjs   (exit 0 = clean, 1 = errors)
 */

import { readFileSync, existsSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const BANK = resolve(ROOT, 'src/constants/semanticDistractors.json');

if (!existsSync(BANK)) {
  console.error(`No bank at ${BANK} — run generate-distractors.mjs first.`);
  process.exit(1);
}

const ALL_VOCAB = JSON.parse(readFileSync(resolve(ROOT, 'src/hsk-vocabulary.json'), 'utf-8'))
  .filter(v => v.hsk <= 3);
const BY_ID = Object.fromEntries(ALL_VOCAB.map(v => [v.id, v]));

const primaryMeaning = (en = '') =>
  en.toLowerCase().replace(/\(.*?\)/g, '').split(/[;]/)[0].trim()
    .replace(/^to /, '').replace(/^a /, '').replace(/^the /, '');
// Strict MC-distractor invariant: a distractor must not mean the same thing as the
// target (else the item has two correct answers). Meaning-equality alone is the guard —
// the old substring requirement let same-meaning non-substring pairs (记得/想起) slip by.
const isSynonym = (a, b) => {
  if (!a || !b) return false;
  if (a.type && b.type && a.type !== b.type) return false;
  return primaryMeaning(a.english) === primaryMeaning(b.english);
};

// Confusion-tag taxonomy — must match DISTRACTOR_TAGS in generate-distractors.mjs.
const TAG_SET = new Set([
  'same-radical', 'near-pinyin', 'same-tone-family', 'semantic-neighbour', 'classic-L2-trap',
]);

const bank = JSON.parse(readFileSync(BANK, 'utf-8'));
const errors = [];

for (const [targetId, list] of Object.entries(bank)) {
  const target = BY_ID[targetId];
  if (!target) { errors.push(`target ${targetId}: not a real HSK 1-3 vocab id`); continue; }
  if (!Array.isArray(list)) { errors.push(`target ${targetId}: value is not an array`); continue; }
  const seen = new Set();
  let valid = 0;
  for (const d of list) {
    const id = d?.id;
    if (!id || !BY_ID[id]) { errors.push(`${targetId} → ${id}: not a real vocab id`); continue; }
    if (id === targetId) { errors.push(`${targetId} → ${id}: distractor equals target`); continue; }
    if (seen.has(id)) { errors.push(`${targetId} → ${id}: duplicate distractor`); continue; }
    if (isSynonym(target, BY_ID[id])) { errors.push(`${targetId} → ${id}: SYNONYM of target (would be a correct answer)`); continue; }
    if ((BY_ID[id].hsk || 1) > (target.hsk || 1) + 1) { errors.push(`${targetId} → ${id}: HSK ${BY_ID[id].hsk} > target HSK ${target.hsk} + 1 (too advanced)`); continue; }
    // Tag is optional on legacy entries but, when present, must be in the taxonomy.
    if (d?.tag != null && !TAG_SET.has(d.tag)) { errors.push(`${targetId} → ${id}: unknown tag "${d.tag}"`); continue; }
    seen.add(id);
    valid++;
  }
  if (valid < 3) errors.push(`${targetId}: only ${valid} valid distractors (need ≥3)`);
}

const total = Object.keys(bank).length;
if (errors.length) {
  console.error(`✗ ${errors.length} problem(s) across ${total} entries:`);
  for (const e of errors.slice(0, 50)) console.error('  ' + e);
  if (errors.length > 50) console.error(`  …and ${errors.length - 50} more`);
  process.exit(1);
}
console.error(`✓ ${total} distractor entries valid.`);
