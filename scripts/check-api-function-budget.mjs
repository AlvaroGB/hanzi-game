#!/usr/bin/env node
/**
 * Vercel Hobby hard-caps 12 Serverless Functions per deployment.
 * Every non-underscore api JS file (except underscore-prefixed paths) counts
 * as one function. Exit 1 when the count exceeds the budget so CI / pre-push
 * can fail closed.
 */
import { readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const API = join(ROOT, 'api');
const BUDGET = 12;

function walk(dir, out = []) {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const e of entries) {
    const full = join(dir, e.name);
    // Underscore-prefixed files/dirs are shared libraries, not functions.
    if (e.name.startsWith('_')) continue;
    if (e.isDirectory()) walk(full, out);
    else if (e.isFile() && e.name.endsWith('.js')) out.push(full);
  }
  return out;
}

const files = walk(API).sort();
const count = files.length;
const rel = files.map((f) => relative(ROOT, f));

console.log(`API serverless functions: ${count} / ${BUDGET}`);
for (const f of rel) console.log(`  ${f}`);

if (count > BUDGET) {
  console.error(`\nFAIL: ${count} > ${BUDGET}. Consolidate under api/_* + vercel.json rewrites.`);
  console.error('See .claude/skills/api-function-budget/SKILL.md and deployment skill.');
  process.exit(1);
}
if (count === BUDGET) {
  console.warn(`\nWARN: at capacity (${BUDGET}). Any new endpoint needs a consolidation first.`);
}
console.log('\nOK');
process.exit(0);
