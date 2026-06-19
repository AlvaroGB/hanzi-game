#!/usr/bin/env node
// Validates src/stories.json against the vocabulary:
//  - every CJK word in every sentence must exist in hsk-vocabulary.json
//  - no matched word may exceed the story's declared HSK level
//  - newWords IDs must exist in the vocabulary
//  - questions must have a valid answerIndex
//
// Mirrors src/utils/segmentSentence.js (plain-node copy: the app module
// pulls in Vite-style JSON imports we can't load here).

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const VOCAB = JSON.parse(readFileSync(join(root, 'src/hsk-vocabulary.json'), 'utf8'));
const STORIES = JSON.parse(readFileSync(join(root, 'src/stories.json'), 'utf8'));

const HANZI_TO_IDS = {};
const VOCAB_BY_ID = {};
for (const v of VOCAB) {
  if (v.hsk > 3) continue; // app targets HSK 1-3; higher entries are test data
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
    if (matched) { tokens.push({ text: matched, ids: HANZI_TO_IDS[matched] }); i += [...matched].length; }
    else { tokens.push({ text: chars[i], unknown: true }); i++; }
  }
  return tokens;
}

let errors = 0;
const fail = (msg) => { console.error(`  ✗ ${msg}`); errors++; };

for (const story of STORIES) {
  console.log(`Story "${story.id}" (${story.title}, HSK ${story.hsk}) — ${story.sentences.length} lines`);
  for (const [idx, line] of story.sentences.entries()) {
    if (!line.zh || !line.py || !line.en) fail(`line ${idx + 1}: missing zh/py/en`);
    for (const tok of segment(line.zh)) {
      if (tok.unknown) {
        fail(`line ${idx + 1}: out-of-vocab character "${tok.text}" in "${line.zh}"`);
        continue;
      }
      const level = Math.min(...tok.ids.map(id => VOCAB_BY_ID[id].hsk));
      if (level > story.hsk) fail(`line ${idx + 1}: "${tok.text}" is HSK ${level}, above story level ${story.hsk}`);
    }
    if (line.speaker && !HANZI_TO_IDS[line.speaker]) fail(`line ${idx + 1}: speaker "${line.speaker}" not in vocab`);
  }
  for (const id of story.newWords ?? []) {
    if (!VOCAB_BY_ID[id]) fail(`newWords: unknown vocab ID "${id}"`);
  }
  for (const [qi, q] of (story.questions ?? []).entries()) {
    if (!q.options?.[q.answerIndex]) fail(`question ${qi + 1}: answerIndex out of range`);
  }
}

if (errors) {
  console.error(`\n${errors} error(s).`);
  process.exit(1);
}
console.log(`\nAll ${STORIES.length} story(ies) valid.`);
