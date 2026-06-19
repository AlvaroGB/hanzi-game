#!/usr/bin/env node
/** Import session JPGs: node scripts/import-session-scenes.mjs id:file.jpg id:file.jpg ... */
import { statSync } from 'fs';
import { execSync } from 'child_process';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const MIN = 50_000;
const args = process.argv.slice(2);
if (!args.length) {
  console.error('Usage: node scripts/import-session-scenes.mjs <id>:<jpgPath> ...');
  process.exit(1);
}

const pairs = [];
for (const arg of args) {
  const i = arg.indexOf(':');
  if (i < 1) { console.error('Bad pair:', arg); process.exit(1); }
  pairs.push([arg.slice(0, i), arg.slice(i + 1)]);
}

const importArgs = [];
for (const [id, src] of pairs) {
  const sz = statSync(src).size;
  if (sz < MIN) { console.warn(`skip ${id}: ${sz} B`); continue; }
  importArgs.push(id, src);
}
if (!importArgs.length) { console.log('Nothing to import.'); process.exit(1); }

execSync(`node scripts/import-tale-scene.mjs ${importArgs.map(a => JSON.stringify(a)).join(' ')}`, {
  cwd: ROOT, stdio: 'inherit',
});