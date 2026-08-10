#!/usr/bin/env node
/**
 * validate-alt-orders.mjs — build gate for the Sentence Builder alternate-order data.
 *
 * src/constants/sentenceAltOrders.json tells the Sentence Builder drill which OTHER
 * tile arrangements to accept as correct. A bad entry there makes the drill say
 * "Correct!" to a wrong answer — the worst failure mode a language app has — so this
 * runs in preflight alongside check:api-budget.
 *
 * Mirrors validate-distractors.mjs. Fails if any entry:
 *   1. keys a `zh` sentence that does not appear verbatim in src/example-sentences.json,
 *   2. keys a sentence that is not Sentence-Builder-eligible (the drill would never
 *      show it, so the entry is dead weight and its tile set is unverifiable),
 *   3. has a value that is not a non-empty array of arrays of strings,
 *   4. contains an alternate that is not an exact multiset-permutation of the
 *      canonical tiles (a different tile bag = an order the learner can never build,
 *      or worse, one that silently drops/duplicates a word),
 *   5. contains an alternate identical to the canonical order (no-op), or
 *   6. lists the same alternate twice.
 *
 * Tokenization comes from scripts/lib/sentence-tiles.mjs, which loads the REAL
 * segmentSentence() the runtime uses — so "the canonical tiles" here means exactly
 * what sentenceBuilderSample() in src/minimal/Study.jsx produces.
 *
 * Usage: node scripts/validate-alt-orders.mjs   (exit 0 = clean, 1 = errors)
 */

import { readFileSync, existsSync } from 'fs';
import { resolve } from 'path';
import { ROOT, makeTiler, loadSentences } from './lib/sentence-tiles.mjs';

const DATA = resolve(ROOT, 'src/constants/sentenceAltOrders.json');

if (!existsSync(DATA)) {
  console.error(`No alt-order data at ${DATA} — run generate-alt-orders.mjs first.`);
  process.exit(1);
}

const bag = (tiles) => {
  const m = new Map();
  for (const t of tiles) m.set(t, (m.get(t) || 0) + 1);
  return [...m.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(e => e[0] + '×' + e[1]).join('|');
};

async function main() {
  const tiler = await makeTiler();
  const sentences = loadSentences();

  // Every `zh` that actually exists in the corpus (a key must be verbatim-present).
  const corpus = new Set();
  for (const list of Object.values(sentences)) {
    for (const s of list || []) if (s?.zh) corpus.add(s.zh);
  }

  const data = JSON.parse(readFileSync(DATA, 'utf-8'));
  const errors = [];
  let alternates = 0;

  for (const [zh, alts] of Object.entries(data)) {
    if (!corpus.has(zh)) {
      errors.push(`"${zh}": orphan — not present verbatim in src/example-sentences.json`);
      continue;
    }
    const t = tiler(zh);
    if (!t) {
      errors.push(`"${zh}": not Sentence-Builder-eligible (fails the sentenceBuilderSample gate) — the drill can never show it`);
      continue;
    }
    if (!Array.isArray(alts) || alts.length === 0) {
      errors.push(`"${zh}": value must be a non-empty array of tile arrays`);
      continue;
    }
    const canonical = bag(t.tiles);
    const canonicalOrder = t.tiles.join('|');
    const seen = new Set();
    for (const alt of alts) {
      if (!Array.isArray(alt) || !alt.length || alt.some(x => typeof x !== 'string')) {
        errors.push(`"${zh}": alternate is not an array of tile strings`);
        continue;
      }
      const order = alt.join('|');
      if (seen.has(order)) { errors.push(`"${zh}": duplicate alternate [${alt.join(' ')}]`); continue; }
      seen.add(order);
      if (order === canonicalOrder) { errors.push(`"${zh}": alternate is identical to the canonical order (no-op)`); continue; }
      if (bag(alt) !== canonical) {
        errors.push(`"${zh}": alternate [${alt.join(' ')}] is not a permutation of the canonical tiles [${t.tiles.join(' ')}]`);
        continue;
      }
      alternates++;
    }
  }

  const total = Object.keys(data).length;
  if (errors.length) {
    console.error(`✗ ${errors.length} problem(s) across ${total} sentences:`);
    for (const e of errors.slice(0, 50)) console.error('  ' + e);
    if (errors.length > 50) console.error(`  …and ${errors.length - 50} more`);
    process.exit(1);
  }
  console.error(`✓ ${total} sentences / ${alternates} alternate orders valid.`);
}

main().catch(e => { console.error(e); process.exit(1); });
