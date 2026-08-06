#!/usr/bin/env node
/**
 * Post-build fence: ear-core must not preload Study / drillContentReady.
 * Opening Sounds used to white-screen when Vite's __vite__mapDeps on ear-core
 * pulled the Study graph. Run after `vite build`.
 */
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const dist = join(process.cwd(), 'dist/assets');
if (!existsSync(dist)) {
  console.error('check-ear-chunk-isolation: dist/assets missing — run build first');
  process.exit(1);
}

const files = readdirSync(dist).filter((f) => f.endsWith('.js'));
const ear = files.find((f) => f.startsWith('ear-core-'));
const sounds = files.find((f) => f.startsWith('Sounds-'));

if (!ear) {
  console.error('check-ear-chunk-isolation: no ear-core-*.js chunk found');
  process.exit(1);
}

const earBody = readFileSync(join(dist, ear), 'utf8');
const banned = ['drillContentReady', 'learnerTruth-', 'Study-'];
const hits = banned.filter((b) => earBody.includes(b));
if (hits.length) {
  console.error(`check-ear-chunk-isolation: ${ear} still references: ${hits.join(', ')}`);
  process.exit(1);
}

if (sounds) {
  const soundsBody = readFileSync(join(dist, sounds), 'utf8');
  const map = soundsBody.match(/__vite__mapDeps=\(.*?m\.f\|\|\(m\.f=(\[[^\]]*\])/);
  if (map) {
    const deps = map[1];
    if (/drillContentReady|Study-|learnerTruth-/.test(deps)) {
      console.error(`check-ear-chunk-isolation: Sounds mapDeps pull Study graph: ${deps}`);
      process.exit(1);
    }
  }
}

console.log(`check-ear-chunk-isolation: ok (${ear}${sounds ? `, ${sounds}` : ''})`);
