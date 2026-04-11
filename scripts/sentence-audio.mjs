#!/usr/bin/env node

import { existsSync, readFileSync } from 'fs';
import { spawnSync } from 'child_process';
import { dirname, resolve } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const MANIFEST_PATH = resolve(ROOT, 'public/audio/manifest.json');

const args = process.argv.slice(2);

const hasFlag = (flag) => args.includes(flag);
const getFlag = (flag) => {
  const idx = args.indexOf(flag);
  return idx >= 0 ? args[idx + 1] : null;
};

const query = args.filter((arg) => !arg.startsWith('--')).join(' ').trim();
const play = hasFlag('--play');
const exact = hasFlag('--exact');
const limit = Number(getFlag('--limit') || 20);

if (!existsSync(MANIFEST_PATH)) {
  console.error(`Missing manifest: ${MANIFEST_PATH}`);
  process.exit(1);
}

const manifest = JSON.parse(readFileSync(MANIFEST_PATH, 'utf8'));
const sentenceEntries = Object.entries(manifest.sentences || {}).map(([text, relPath]) => ({
  text,
  relPath,
  absPath: resolve(ROOT, 'public/audio', relPath),
}));

const normalizedQuery = query.toLowerCase();
const matches = !query
  ? sentenceEntries.slice(0, limit)
  : sentenceEntries.filter((entry) => {
      const haystack = entry.text.toLowerCase();
      return exact ? haystack === normalizedQuery : haystack.includes(normalizedQuery);
    }).slice(0, limit);

if (!matches.length) {
  console.log('No matching sentence audio found.');
  process.exit(0);
}

for (const match of matches) {
  console.log(`${match.text}`);
  console.log(`  ${match.relPath}`);
  console.log(`  ${match.absPath}`);
}

if (!play) process.exit(0);

const player = process.platform === 'darwin' ? 'afplay' : 'ffplay';
const playerArgs = process.platform === 'darwin'
  ? []
  : ['-nodisp', '-autoexit', '-loglevel', 'error'];

for (const match of matches) {
  console.log(`\nPlaying: ${match.text}`);
  const result = spawnSync(player, [...playerArgs, match.absPath], { stdio: 'inherit' });
  if (result.error) {
    console.error(`Failed to launch ${player}: ${result.error.message}`);
    process.exit(1);
  }
}
