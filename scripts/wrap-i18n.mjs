#!/usr/bin/env node
// Dev helper: wrap known user-facing strings in a MinimalApp file with t(...).
//
// Usage: node scripts/wrap-i18n.mjs src/minimal/Home.jsx "String one" "String two"
//        node scripts/wrap-i18n.mjs src/minimal/Home.jsx --from-keys
//
// `--from-keys` pulls every key that already exists in UI_STRINGS.spanish, so a
// file only gets wrapped for strings we have actually translated — no risk of
// wrapping something and leaving it keyless.
//
// Only touches two shapes, both unambiguous:
//   >Some text<              →  >{t('Some text')}<
//   title="Some text"        →  title={t('Some text')}   (also aria-label, tip,
//                               tipTitle, label, placeholder)
//
// It deliberately does NOT touch template literals, ternaries or concatenations
// — those need a human to decide on `{vars}`. After running, ALWAYS run
// scripts/check-i18n-scope.mjs: this rewrites text wherever it appears in the
// file, including inside sibling components that never bound `t`.

import { readFileSync, writeFileSync } from 'node:fs';

const [, , file, ...rest] = process.argv;
if (!file) {
  console.error('usage: wrap-i18n.mjs <file.jsx> [--from-keys | "String" ...]');
  process.exit(2);
}

const spanishKeys = () => {
  const src = readFileSync('src/utils/i18n.js', 'utf8');
  const start = src.indexOf('const UI_STRINGS = {');
  const end = src.indexOf('const ALL_UI_STRING_KEYS');
  const body = src.slice(start, end);
  const keys = [];
  for (const m of body.matchAll(/^ {4}(?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)")\s*:/gm)) {
    keys.push((m[1] ?? m[2]).replace(/\\'/g, "'").replace(/\\\\/g, '\\'));
  }
  return keys;
};

const strings = rest[0] === '--from-keys' ? spanishKeys() : rest;
// Longest first so "Clear all progress" wins over "Clear".
strings.sort((a, b) => b.length - a.length);

const escapeRe = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const jsKey = (x) => `'${x.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;

let src = readFileSync(file, 'utf8');
let props = 0;
let text = 0;

for (const str of strings) {
  if (!str || str.length < 2) continue;
  const e = escapeRe(str);
  src = src.replace(
    new RegExp(`(title|tipTitle|aria-label|tip|label|placeholder)="${e}"`, 'g'),
    (_m, attr) => { props += 1; return `${attr}={t(${jsKey(str)})}`; },
  );
  src = src.replace(
    new RegExp(`>(\\s*)${e}(\\s*)<`, 'g'),
    (_m, a, b) => { text += 1; return `>${a}{t(${jsKey(str)})}${b}<`; },
  );
}

writeFileSync(file, src);
console.log(`${file}: ${props} prop(s), ${text} text node(s) wrapped`);
console.log('→ now run: node scripts/check-i18n-scope.mjs');
