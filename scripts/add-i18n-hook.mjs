#!/usr/bin/env node
// Companion to check-i18n-scope.mjs: insert `const { t } = useUiLanguage();`
// into every component in a file that calls t() without binding it.
//
// Usage: node scripts/add-i18n-hook.mjs src/minimal/Library.jsx
//
// A big screen splits into dozens of small presentational components, and
// wrapping strings hits all of them at once — Library alone needed the hook in
// 19 places. Doing that by hand is where the `t is not defined` crashes come
// from, so the detection and the fix share one definition of "binds t".

import { readFileSync, writeFileSync } from 'node:fs';

const file = process.argv[2];
if (!file) {
  console.error('usage: add-i18n-hook.mjs <file.jsx>');
  process.exit(2);
}

const HOOK = 'useUiLanguage';
const IMPORT = `import { ${HOOK} } from './${HOOK}.js';`;

const stripComments = (src) => src
  .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
  .replace(/(^|[^:])\/\/[^\n]*/g, (m, p1) => p1 + ' '.repeat(m.length - p1.length));

// `export function Foo()` must match too — missing that made ownership fall
// through to the previous helper and mis-blamed pure functions.
const FN_DECL = /^(?:export\s+)?(?:default\s+)?function\s+([A-Za-z0-9_]+)\s*\(/;
const CONST_FN = /^(?:export\s+)?const\s+([A-Za-z0-9_]+)\s*=\s*(?:\([^)]*\)|[A-Za-z0-9_]+)\s*=>/;
const T_CALL = /(?<![.\w'’])t\(/;

let raw = readFileSync(file, 'utf8');
const scan = stripComments(raw).split('\n');

const fns = [];
scan.forEach((line, i) => {
  const m = line.match(FN_DECL) || line.match(CONST_FN);
  if (m) fns.push({ name: m[1], line: i });
});

const ownerOf = (i) => {
  let owner = null;
  for (const fn of fns) if (fn.line <= i) owner = fn;
  return owner;
};

const provides = new Set();
scan.forEach((line, i) => {
  if (line.includes(HOOK) && /\bt\b/.test(line)) provides.add(ownerOf(i)?.name);
  if (/^\s*(?:export\s+)?(?:default\s+)?(?:function\s+[A-Za-z0-9_]+|const\s+[A-Za-z0-9_]+\s*=)\s*\(?\{[^}]*\bt\b[^}]*\}/.test(line)) {
    provides.add(ownerOf(i)?.name);
  }
});

const needs = new Set();
scan.forEach((line, i) => {
  if (!T_CALL.test(line)) return;
  if (line.includes(HOOK)) return;
  const owner = ownerOf(i);
  if (owner && !provides.has(owner.name)) needs.add(owner.name);
});

if (!needs.size) {
  console.log(`${file}: nothing to do`);
  process.exit(0);
}

// Insert bottom-up so earlier line numbers stay valid.
const lines = raw.split('\n');
// Only PascalCase names get a hook: hooks are illegal in plain helpers, and a
// mis-attributed call must never turn `exactPinyinKey()` into a fake component.
const isComponent = (name) => /^[A-Z]/.test(name);
const skipped = [...needs].filter((n) => !isComponent(n));
if (skipped.length) {
  console.error(`  ! not components, skipped (fix by hand): ${skipped.join(', ')}`);
}
const targets = fns
  .filter((f) => needs.has(f.name) && isComponent(f.name))
  .sort((a, b) => b.line - a.line);

for (const fn of targets) {
  // Walk from the declaration to the line that opens the body.
  let i = fn.line;
  while (i < lines.length && !lines[i].includes('{')) i += 1;
  // Multi-line signatures: the body opens at the first `) {` / `=> {`.
  while (i < lines.length && !/(\)\s*\{|=>\s*\{)\s*$/.test(lines[i])) i += 1;
  if (i >= lines.length) {
    console.error(`  ! could not locate body of ${fn.name} — add the hook by hand`);
    continue;
  }
  const indent = (lines[i].match(/^\s*/) || [''])[0] + '  ';
  lines.splice(i + 1, 0, `${indent}const { t } = ${HOOK}();`);
}

raw = lines.join('\n');
if (!raw.includes(IMPORT)) {
  const all = raw.split('\n');
  // Insert after the last import STATEMENT, not the last line that starts with
  // "import". A multi-line `import {\n  A, B,\n} from '…'` ends several lines
  // later, and splicing after its first line drops the new import INSIDE the
  // braces — which is a parse error, not a lint nit (it broke Study.jsx).
  let last = -1;
  let i = 0;
  while (i < all.length) {
    if (/^import\s/.test(all[i])) {
      let j = i;
      while (j < all.length && !all[j].includes("from '") && !all[j].trimEnd().endsWith(';')) j += 1;
      last = j;
      i = j + 1;
    } else {
      i += 1;
    }
  }
  all.splice(last + 1, 0, IMPORT);
  raw = all.join('\n');
}

writeFileSync(file, raw);
console.log(`${file}: hook added to ${targets.length} component(s): ${targets.map((f) => f.name).reverse().join(', ')}`);
