#!/usr/bin/env node
// Guard: every `t(...)` call must sit in a component that actually has `t`.
//
// Wrapping strings for translation is mechanical enough to script, and that is
// exactly the danger: a file-wide replace happily rewrites a string inside a
// SIBLING component that never called useUiLanguage(). The result is
// `ReferenceError: t is not defined` at render — which React escalates to the
// error boundary, so a single missed helper blanks the whole app rather than
// showing one untranslated label. That shipped once during the Settings pass
// (DailyLadder) and was only caught by opening the page.
//
// This walks src/minimal/*.jsx, maps every t() call to its enclosing function,
// and fails if that function neither destructures `t` from useUiLanguage() nor
// receives it as a prop.
//
// Usage: node scripts/check-i18n-scope.mjs

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const DIR = 'src/minimal';
const files = readdirSync(DIR)
  .filter((f) => f.endsWith('.jsx') && !f.includes('.test.'))
  .sort();

// A top-level function declaration or `const X = (...) =>` component.
// `export function Foo()` must match too — missing that made ownership fall
// through to the previous helper and mis-blamed pure functions.
const FN_DECL = /^(?:export\s+)?(?:default\s+)?function\s+([A-Za-z0-9_]+)\s*\(/;
const CONST_FN = /^(?:export\s+)?const\s+([A-Za-z0-9_]+)\s*=\s*(?:\([^)]*\)|[A-Za-z0-9_]+)\s*=>/;

// `t(` but not `.t(`, `set(`, or `doesn't (`. No whitespace before the paren and
// no apostrophe before the t — English contractions inside prose comments ("it
// doesn't (yet) matter") otherwise read as a call and produce false positives.
const T_CALL = /(?<![.\w'’])t\(/;

// Blank out comments so prose can never look like code. Block comments and JSX
// `{/* … */}` both span lines, so this runs on the whole file before splitting.
const stripComments = (src) => src
  .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
  .replace(/(^|[^:])\/\/[^\n]*/g, (m, p1) => p1 + ' '.repeat(m.length - p1.length));

let failures = 0;
let scanned = 0;
let calls = 0;

for (const file of files) {
  const path = join(DIR, file);
  // Comments blanked (line numbers preserved) so prose can't masquerade as code.
  const lines = stripComments(readFileSync(path, 'utf8')).split('\n');

  const fns = [];
  lines.forEach((line, i) => {
    const m = line.match(FN_DECL) || line.match(CONST_FN);
    if (m) fns.push({ name: m[1], line: i + 1 });
  });
  if (!fns.length) continue;

  const ownerOf = (lineNo) => {
    let owner = null;
    for (const fn of fns) if (fn.line <= lineNo) owner = fn;
    return owner ? owner.name : '<module>';
  };

  // Functions that bind `t`: from the hook, or as a destructured prop.
  const provides = new Set();
  lines.forEach((line, i) => {
    if (/useUiLanguage\s*\(/.test(line) && /\bt\b/.test(line)) provides.add(ownerOf(i + 1));
    // `function Foo({ t, ... })` / `({ t })` arrow props
    if (/^\s*(?:export\s+)?(?:default\s+)?(?:function\s+[A-Za-z0-9_]+|const\s+[A-Za-z0-9_]+\s*=)\s*\(?\{[^}]*\bt\b[^}]*\}/.test(line)) {
      provides.add(ownerOf(i + 1));
    }
  });

  const offenders = new Map();
  lines.forEach((line, i) => {
    const src = line.trim();
    if (src.startsWith('//') || src.startsWith('*')) return;
    if (/useUiLanguage/.test(src)) return;
    if (!T_CALL.test(line)) return;
    calls += 1;
    const owner = ownerOf(i + 1);
    if (provides.has(owner)) return;
    if (!offenders.has(owner)) offenders.set(owner, []);
    offenders.get(owner).push(i + 1);
  });

  scanned += 1;
  for (const [owner, lns] of offenders) {
    failures += 1;
    console.error(
      `✗ ${path}: ${owner}() calls t() at line${lns.length > 1 ? 's' : ''} ${lns.join(', ')} `
      + 'but never binds it — add `const { t } = useUiLanguage();` or pass `t` in.',
    );
  }
}

if (failures) {
  console.error(`\n${failures} component(s) call t() out of scope.`);
  process.exit(1);
}
console.log(`OK — ${calls} t() call(s) across ${scanned} file(s), all in scope.`);
