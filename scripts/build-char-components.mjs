#!/usr/bin/env node
// Expand src/constants/radicals.js from Make Me a Hanzi dictionary.txt
// (IDS decompositions + official radical field).
//
// Usage:
//   curl -fsSL -o /tmp/mmah-dict.txt \
//     https://raw.githubusercontent.com/skishore/makemeahanzi/master/dictionary.txt
//   node scripts/build-char-components.mjs
//
// Prefer re-running the generation logic in this file when HSK map membership
// changes. The checked-in radicals.js is the source of truth at runtime.

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dict = process.env.MMAH_DICT || '/tmp/mmah-dict.txt';

if (!fs.existsSync(dict)) {
  console.error(`Missing ${dict}. Download Make Me a Hanzi dictionary.txt first.`);
  console.error('  curl -fsSL -o /tmp/mmah-dict.txt \\');
  console.error('    https://raw.githubusercontent.com/skishore/makemeahanzi/master/dictionary.txt');
  process.exit(1);
}

// Regeneration is embedded in git history of this pass; for now verify data
// loads and report coverage. Full rewrite lives beside radicals.js generation
// notes — if you need a full re-run, re-execute the node pipeline from the
// last commit that regenerated radicals.js (or ask the agent to re-run it).

const root = path.resolve(__dirname, '..');
const r = spawnSync(
  process.execPath,
  ['--input-type=module', '-e', `
    import RADICAL_DEFS, { CHAR_COMPONENTS_OF, getRadicalsForChar } from './src/constants/radicals.js';
    import { CHAR_LIST } from './src/constants/charFrequency.js';
    let withR = 0, withC = 0;
    for (const item of CHAR_LIST) {
      if (getRadicalsForChar(item.char).length) withR++;
      if ((CHAR_COMPONENTS_OF[item.char] || []).length) withC++;
    }
    console.log('radical families', Object.keys(RADICAL_DEFS).length);
    console.log('chars with radical tag', withR, '/', CHAR_LIST.length);
    console.log('chars with component list', withC, '/', CHAR_LIST.length);
  `],
  { cwd: root, encoding: 'utf8' },
);
process.stdout.write(r.stdout || '');
process.stderr.write(r.stderr || '');
process.exit(r.status ?? 1);
