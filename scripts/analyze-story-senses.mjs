#!/usr/bin/env node
// One-off analysis: for every sentence in every story, segment `zh` and list
// each MULTI-MEANING word occurrence with candidate meaning-ids + glosses.
// Loads vocab exactly like validate-stories.mjs (hsk<=3 to match runtime).

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const VOCAB = JSON.parse(readFileSync(join(root, 'src/hsk-vocabulary.json'), 'utf8'));
const STORIES = JSON.parse(readFileSync(join(root, 'src/stories.json'), 'utf8'));

const HANZI_TO_IDS = {};
const VOCAB_BY_ID = {};
for (const v of VOCAB) {
  if (v.hsk > 3) continue;
  (HANZI_TO_IDS[v.hanzi] ??= []).push(v.id);
  VOCAB_BY_ID[v.id] = v;
}
const MAX_LEN = Math.max(...Object.keys(HANZI_TO_IDS).map(k => [...k].length));
const isCjk = (ch) => /[㐀-鿿豈-﫿]/.test(ch);

function segment(zh) {
  const chars = [...zh];
  const tokens = [];
  let i = 0;
  while (i < chars.length) {
    if (!isCjk(chars[i])) { i++; continue; }
    let matched = null;
    for (let len = Math.min(MAX_LEN, chars.length - i); len >= 1; len--) {
      const slice = chars.slice(i, i + len).join('');
      if (HANZI_TO_IDS[slice]) { matched = slice; break; }
    }
    if (matched) { tokens.push(matched); i += [...matched].length; }
    else { i++; }
  }
  return tokens;
}

const formCounts = {};
let total = 0;
let collisions = 0;

for (const story of STORIES) {
  for (const [idx, line] of story.sentences.entries()) {
    const toks = segment(line.zh);
    const multi = toks.filter(t => HANZI_TO_IDS[t].length > 1);
    if (!multi.length) continue;
    // collision detection: same multi-meaning form twice in one sentence
    const seen = {};
    for (const t of multi) seen[t] = (seen[t] || 0) + 1;
    const dupForms = Object.entries(seen).filter(([, c]) => c > 1).map(([f]) => f);
    const existingSense = line.sense || {};
    console.log(`\n=== [${story.id}] L${idx + 1}  ${line.zh}`);
    console.log(`    EN: ${line.en}`);
    if (dupForms.length) console.log(`    !! DUP forms in sentence: ${dupForms.join(', ')}`);
    const uniqForms = [...new Set(multi.map(t => t))];
    for (const form of uniqForms) {
      total++;
      formCounts[form] = (formCounts[form] || 0) + 1;
      const cands = HANZI_TO_IDS[form].map(id => {
        const v = VOCAB_BY_ID[id];
        return `${id} [${v.type}] = "${v.english}"`;
      });
      const cur = existingSense[form] ? `  (current: ${existingSense[form]})` : '';
      console.log(`    ${form}:${cur}`);
      for (const c of cands) console.log(`        ${c}`);
    }
  }
}

// collisions (counted per sentence-form)
for (const story of STORIES) {
  for (const line of story.sentences) {
    const toks = segment(line.zh).filter(t => HANZI_TO_IDS[t].length > 1);
    const seen = {};
    for (const t of toks) seen[t] = (seen[t] || 0) + 1;
    for (const c of Object.values(seen)) if (c > 1) collisions++;
  }
}

console.log(`\n\n===== SUMMARY =====`);
console.log(`Distinct multi-meaning forms: ${Object.keys(formCounts).length}`);
console.log(`Total (sentence,form) occurrences needing sense: ${total}`);
console.log(`Per-sentence dup collisions: ${collisions}`);
console.log(`\nForm frequency:`);
for (const [f, c] of Object.entries(formCounts).sort((a, b) => b[1] - a[1])) {
  console.log(`  ${f}: ${c}  -> ${HANZI_TO_IDS[f].join(', ')}`);
}
