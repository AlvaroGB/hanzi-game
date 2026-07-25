#!/usr/bin/env node
/**
 * Split hsk-vocabulary.json into per-level files for deferred loading.
 * HSK 0 (glue) is bundled with HSK 1. Rare HSK 4 test rows ride with HSK 3.
 *
 *   node scripts/split-vocab.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const all = JSON.parse(fs.readFileSync(path.join(root, 'src/hsk-vocabulary.json'), 'utf8'));
const outDir = path.join(root, 'src/data');
fs.mkdirSync(outDir, { recursive: true });

const hsk1 = all.filter((v) => (v.hsk ?? 0) <= 1);
const hsk2 = all.filter((v) => v.hsk === 2);
const hsk3 = all.filter((v) => v.hsk >= 3);

for (const [name, data] of [
  ['vocab-hsk1.json', hsk1],
  ['vocab-hsk2.json', hsk2],
  ['vocab-hsk3.json', hsk3],
]) {
  const p = path.join(outDir, name);
  fs.writeFileSync(p, JSON.stringify(data));
  console.log(name, data.length, 'entries', fs.statSync(p).size, 'bytes');
}
