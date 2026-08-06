#!/usr/bin/env node
/**
 * Audit: single-character meanings vs compound bleed.
 *
 * Flags places where learners might think an isolated hanzi "means" a compound's
 * gloss, or where Characters-map glosses come only from breakdown labels
 * (no standalone HSK bank entry).
 *
 * Usage: node scripts/audit-bound-morphemes.mjs
 * Exit 0 always (report only) unless --strict and high-severity hits exist.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

const vocab = [
  ...require(path.join(root, 'src/data/vocab-hsk1.json')),
  ...require(path.join(root, 'src/data/vocab-hsk2.json')),
  ...require(path.join(root, 'src/data/vocab-hsk3.json')),
].filter((v) => (v.hsk ?? 0) >= 1 && (v.hsk ?? 0) <= 3);

const { CHAR_LIST } = await import(path.join(root, 'src/constants/charFrequency.js'));

function normGloss(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/^\(+|\)+$/g, '')
    .replace(/^to\s+/, '')
    .replace(/\s*\([^)]*\)\s*/g, ' ')
    .replace(/[.,;:!?'"“”]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function firstSense(s) {
  return normGloss(String(s || '').split(/[;,]/)[0]);
}

function tokens(s) {
  return new Set(normGloss(s).split(' ').filter((t) => t.length > 1));
}

function jaccard(a, b) {
  if (!a.size || !b.size) return 0;
  let inter = 0;
  for (const t of a) if (b.has(t)) inter += 1;
  return inter / (a.size + b.size - inter);
}

const singles = vocab.filter((w) => [...w.hanzi].length === 1);
const compounds = vocab.filter((w) => [...w.hanzi].length >= 2);

// char → compounds containing it
const compoundsByChar = new Map();
for (const w of compounds) {
  for (const c of [...w.hanzi]) {
    if (!compoundsByChar.has(c)) compoundsByChar.set(c, []);
    compoundsByChar.get(c).push(w);
  }
}

const report = {
  totals: {
    vocab: vocab.length,
    singles: singles.length,
    compounds: compounds.length,
    glyphs: CHAR_LIST.length,
    glyphsWithSingleIds: CHAR_LIST.filter((c) => c.singleIds?.length).length,
    glyphsWithoutSingleIds: CHAR_LIST.filter((c) => !c.singleIds?.length).length,
  },
  // Characters map: gloss from breakdown only (no bank single-char meaning)
  glyphGlossNoBank: [],
  // Single-char bank entry whose gloss ≈ a compound it sits in
  singleGlossMatchesCompound: [],
  // Single-char bank entry with empty/weak free use signals (suffix/particle only)
  likelyBoundBankEntries: [],
  // Single-char gloss is a near-substring of exactly one compound gloss
  glossEchoesOneCompound: [],
};

const BOUND_HINT = /\b(suffix|prefix|particle|marker|measure word|mw:|ordinal|plural|possessive|-ness|-er|-ify|-ing)\b/i;

for (const item of CHAR_LIST) {
  if (item.singleIds?.length) continue;
  if (!item.gloss) continue;
  const hosts = (compoundsByChar.get(item.char) || [])
    .slice(0, 8)
    .map((w) => `${w.hanzi} (${firstSense(w.english)})`);
  report.glyphGlossNoBank.push({
    char: item.char,
    rank: item.rank,
    hskMin: item.hskMin,
    gloss: item.gloss,
    wordCount: item.wordCount,
    sampleCompounds: hosts,
  });
}

for (const w of singles) {
  const hosts = compoundsByChar.get(w.hanzi) || [];
  const g = firstSense(w.english);
  const gTok = tokens(w.english);

  if (BOUND_HINT.test(w.english) || BOUND_HINT.test(w.type || '')) {
    report.likelyBoundBankEntries.push({
      id: w.id,
      hanzi: w.hanzi,
      english: w.english,
      type: w.type,
      hsk: w.hsk,
      compoundCount: hosts.length,
    });
  }

  let best = null;
  for (const c of hosts) {
    const cg = firstSense(c.english);
    const score = jaccard(gTok, tokens(c.english));
    const equal = g && cg && (g === cg || cg.includes(g) || g.includes(cg));
    if (equal || score >= 0.6) {
      const hit = {
        score: equal ? 1 : score,
        compoundId: c.id,
        compound: c.hanzi,
        compoundEnglish: c.english,
      };
      if (!best || hit.score > best.score) best = hit;
    }
  }
  if (best && best.score >= 0.75) {
    report.singleGlossMatchesCompound.push({
      id: w.id,
      hanzi: w.hanzi,
      english: w.english,
      hsk: w.hsk,
      ...best,
      otherCompounds: hosts.length,
    });
  }

  // Echo: single gloss is contained in exactly one compound's gloss, and that
  // compound's gloss is much longer (suggests peeled meaning).
  if (g.length >= 3) {
    const echoes = hosts.filter((c) => {
      const cg = firstSense(c.english);
      return cg.length >= g.length + 3 && cg.includes(g);
    });
    if (echoes.length === 1 && hosts.length >= 2) {
      // Only flag when other compounds do NOT share the same gloss core
      const othersShare = hosts.some((c) => c.id !== echoes[0].id && firstSense(c.english).includes(g));
      if (!othersShare) {
        report.glossEchoesOneCompound.push({
          id: w.id,
          hanzi: w.hanzi,
          english: w.english,
          compound: echoes[0].hanzi,
          compoundEnglish: echoes[0].english,
          otherCompounds: hosts.length - 1,
        });
      }
    }
  }
}

// Sort for readability
report.glyphGlossNoBank.sort((a, b) => a.rank - b.rank);
report.singleGlossMatchesCompound.sort((a, b) => b.score - a.score || a.hanzi.localeCompare(b.hanzi, 'zh'));
report.likelyBoundBankEntries.sort((a, b) => a.hsk - b.hsk || a.hanzi.localeCompare(b.hanzi, 'zh'));
report.glossEchoesOneCompound.sort((a, b) => a.hanzi.localeCompare(b.hanzi, 'zh'));

const outDir = path.join(root, 'scripts/out');
fs.mkdirSync(outDir, { recursive: true });
const outPath = path.join(outDir, 'bound-morpheme-audit.json');
fs.writeFileSync(outPath, JSON.stringify(report, null, 2));

function printSection(title, rows, limit = 25, fmt) {
  console.log(`\n## ${title} (${rows.length})`);
  if (!rows.length) {
    console.log('(none)');
    return;
  }
  for (const row of rows.slice(0, limit)) console.log(fmt(row));
  if (rows.length > limit) console.log(`… +${rows.length - limit} more`);
}

console.log('# Bound-morpheme / compound-bleed audit');
console.log(JSON.stringify(report.totals, null, 2));
console.log(`\nFull JSON → ${path.relative(root, outPath)}`);

printSection(
  'Glyphs with Characters gloss but NO single-char bank entry (breakdown fallback)',
  report.glyphGlossNoBank,
  40,
  (r) => `  ${r.char}  #${r.rank}  “${r.gloss}”  in ${r.wordCount} words  e.g. ${r.sampleCompounds.slice(0, 3).join('; ')}`,
);

printSection(
  'Single-char bank gloss ≈ a compound containing it (review — often OK roots)',
  report.singleGlossMatchesCompound,
  40,
  (r) => `  ${r.hanzi} “${r.english}” ≈ ${r.compound} “${r.compoundEnglish}”  [score ${r.score.toFixed(2)}]`,
);

printSection(
  'Bank singles that look bound (suffix/particle/MW language)',
  report.likelyBoundBankEntries,
  40,
  (r) => `  ${r.id}  “${r.english}”  (${r.type || '?'})  in ${r.compoundCount} compounds`,
);

printSection(
  'Single gloss echoed by exactly one longer compound (possible peel)',
  report.glossEchoesOneCompound,
  40,
  (r) => `  ${r.hanzi} “${r.english}” ←? ${r.compound} “${r.compoundEnglish}”`,
);

const strict = process.argv.includes('--strict');
if (strict && report.glossEchoesOneCompound.length > 0) {
  console.error('\n--strict: glossEchoesOneCompound non-empty');
  process.exit(1);
}
