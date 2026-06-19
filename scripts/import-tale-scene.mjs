#!/usr/bin/env node
/** Usage: node scripts/import-tale-scene.mjs <storyId> <jpgPath> [storyId2 jpg2 ...] */
import sharp from 'sharp';
import { statSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '..');
const incoming = join(root, 'public', 'tales', '_incoming');
const MIN = 50_000;
const args = process.argv.slice(2);

if (args.length < 2 || args.length % 2 !== 0) {
  console.error('Usage: node scripts/import-tale-scene.mjs <id> <jpg> [<id> <jpg> ...]');
  process.exit(1);
}

let ok = 0;
for (let i = 0; i < args.length; i += 2) {
  const id = args[i];
  const src = args[i + 1];
  const sz = statSync(src).size;
  if (sz < MIN) {
    console.warn(`skip ${id}: source too small (${sz} B)`);
    continue;
  }
  const dest = join(incoming, `${id}.png`);
  await sharp(src).png().toFile(dest);
  console.log(`${id} ← ${src} (${(statSync(dest).size / 1024).toFixed(0)} KB png)`);
  ok++;
}

if (ok) {
  const { execSync } = await import('child_process');
  execSync('node scripts/generate-tale-scenes.mjs', { cwd: root, stdio: 'inherit' });
}