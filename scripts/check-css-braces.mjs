#!/usr/bin/env node
/**
 * Catches the class of build break that only surfaces at Vite CSS parse time:
 * unbalanced `{` / `}` in source CSS (e.g. tokens.css). Cheap preflight before
 * a full `npm run build` / Vercel deploy.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const SCAN_DIRS = ['src', 'public'].map((d) => join(ROOT, d));

function walkCss(dir, out = []) {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const e of entries) {
    if (e.name === 'node_modules' || e.name === 'dist' || e.name.startsWith('.')) continue;
    const full = join(dir, e.name);
    if (e.isDirectory()) walkCss(full, out);
    else if (e.isFile() && e.name.endsWith('.css')) out.push(full);
  }
  return out;
}

function stripComments(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, '');
}

function braceBalance(css) {
  let n = 0;
  let min = 0;
  for (const ch of css) {
    if (ch === '{') n += 1;
    else if (ch === '}') {
      n -= 1;
      if (n < min) min = n;
    }
  }
  return { n, min };
}

const files = SCAN_DIRS.flatMap((d) => walkCss(d)).sort();
let failed = 0;
for (const f of files) {
  const raw = readFileSync(f, 'utf8');
  const { n, min } = braceBalance(stripComments(raw));
  const rel = relative(ROOT, f);
  if (n !== 0 || min < 0) {
    failed += 1;
    console.error(`FAIL ${rel}: net braces ${n}, min depth ${min}`);
  } else {
    console.log(`ok   ${rel}`);
  }
}

if (failed) {
  console.error(`\n${failed} CSS file(s) with unbalanced braces — Vite/Vercel build will fail.`);
  process.exit(1);
}
console.log(`\nOK (${files.length} CSS files)`);
process.exit(0);
