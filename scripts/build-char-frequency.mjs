#!/usr/bin/env node
// Build src/constants/charFrequency.js — HSK 1–3 unique characters ordered by
// modern Chinese frequency (Rime essay aggregation, checked in at
// scripts/data/char-essay-freq.json).
//
// Usage: node scripts/build-char-frequency.mjs
// Re-run after vocab changes so the grid stays in sync with the bank.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

// splitPinyinSyllables is pure ESM — load via dynamic import.
const { splitPinyinSyllables } = await import(
  path.join(root, 'src/minimal/pinyinTone.js')
);

const essayFreq = JSON.parse(
  fs.readFileSync(path.join(__dirname, 'data/char-essay-freq.json'), 'utf8'),
);

const all = [
  ...require(path.join(root, 'src/data/vocab-hsk1.json')),
  ...require(path.join(root, 'src/data/vocab-hsk2.json')),
  ...require(path.join(root, 'src/data/vocab-hsk3.json')),
].filter((v) => (v.hsk ?? 0) >= 1 && (v.hsk ?? 0) <= 3);

// wordBreakdown is ESM-ish CJS export — evaluate the object literal.
let WORD_BREAKDOWN = {};
try {
  const raw = fs.readFileSync(path.join(root, 'src/constants/wordBreakdown.js'), 'utf8');
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  WORD_BREAKDOWN = new Function(`return (${raw.slice(start, end + 1)})`)();
} catch {
  /* gloss fallback optional */
}

const isHanzi = (c) => /[\u4e00-\u9fff]/.test(c);
const hasToneMark = (s) => /[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/.test(s || '');
const meta = new Map();
// char → Map(syllable → score) for multi-char fallback voting
const pyVotes = new Map();

function votePinyin(char, syllable, weight = 1) {
  if (!char || !syllable) return;
  if (!pyVotes.has(char)) pyVotes.set(char, new Map());
  const m = pyVotes.get(char);
  // Prefer tone-marked readings; more occurrences win.
  const score = weight + (hasToneMark(syllable) ? 1000 : 0);
  m.set(syllable, (m.get(syllable) || 0) + score);
}

function bestVotedPinyin(char) {
  const m = pyVotes.get(char);
  if (!m || m.size === 0) return null;
  let best = null;
  let bestScore = -1;
  for (const [syl, score] of m) {
    if (score > bestScore) {
      bestScore = score;
      best = syl;
    }
  }
  return best;
}

for (const e of all) {
  const chars = [...e.hanzi].filter(isHanzi);
  for (const c of chars) {
    if (!meta.has(c)) {
      meta.set(c, {
        char: c,
        wordCount: 0,
        hskMin: e.hsk || 99,
        singleIds: [],
        pinyin: null,
        gloss: null,
      });
    }
    const m = meta.get(c);
    m.wordCount += 1;
    if ((e.hsk || 99) < m.hskMin) m.hskMin = e.hsk;
  }
  if (chars.length === 1) {
    const m = meta.get(chars[0]);
    m.singleIds.push(e.id);
    if (!m.pinyin) {
      m.pinyin = e.pinyin || null;
      m.gloss = e.english || null;
    } else if (
      m.gloss && /measure word/i.test(m.gloss)
      && e.english && !/measure word/i.test(e.english)
    ) {
      m.pinyin = e.pinyin || m.pinyin;
      m.gloss = e.english;
    }
  } else if (chars.length >= 2 && e.pinyin) {
    // Recover per-character pinyin from compounds (most HSK glyphs only appear
    // inside multi-character words — single-char entries are sparse).
    const syls = splitPinyinSyllables(e.pinyin);
    if (syls.length === chars.length) {
      // Prefer shorter compounds (syllable alignment is more reliable).
      const weight = Math.max(1, 8 - chars.length);
      for (let i = 0; i < chars.length; i++) votePinyin(chars[i], syls[i], weight);
    }
  }
}

// Apply multi-char pinyin votes only where single-char vocab didn't set one.
for (const [c, m] of meta) {
  if (m.pinyin) continue;
  const voted = bestVotedPinyin(c);
  if (voted) m.pinyin = voted;
}

for (const [c, m] of meta) {
  if (m.gloss) continue;
  for (const parts of Object.values(WORD_BREAKDOWN)) {
    if (!Array.isArray(parts)) continue;
    const hit = parts.find((p) => p && p.char === c && p.meaning);
    if (hit) {
      m.gloss = hit.meaning;
      break;
    }
  }
}

const ranked = [...meta.values()].sort((a, b) => {
  const fa = essayFreq[a.char] || 0;
  const fb = essayFreq[b.char] || 0;
  if (fb !== fa) return fb - fa;
  if (b.wordCount !== a.wordCount) return b.wordCount - a.wordCount;
  return a.char.localeCompare(b.char, 'zh');
});
ranked.forEach((m, i) => { m.rank = i + 1; });

const tokenStream = [];
for (const e of all) {
  for (const c of [...e.hanzi]) if (isHanzi(c)) tokenStream.push(c);
}
const totalTokens = tokenStream.length;
const rankOf = new Map(ranked.map((m) => [m.char, m.rank]));

const COVERAGE_CURVE = new Array(ranked.length + 1).fill(0);
const hist = new Array(ranked.length + 2).fill(0);
for (const c of tokenStream) hist[rankOf.get(c)] += 1;
let cum = 0;
for (let k = 1; k <= ranked.length; k++) {
  cum += hist[k];
  COVERAGE_CURVE[k] = +(cum / totalTokens).toFixed(5);
}

const wordChars = all.map((e) => [...e.hanzi].filter(isHanzi));
const WORD_COVERAGE_CURVE = new Array(ranked.length + 1).fill(0);
for (let k = 1; k <= ranked.length; k++) {
  let full = 0;
  for (const chars of wordChars) {
    if (chars.length && chars.every((c) => rankOf.get(c) <= k)) full += 1;
  }
  WORD_COVERAGE_CURVE[k] = +(full / all.length).toFixed(5);
}

const list = ranked.map((m) => ({
  c: m.char,
  r: m.rank,
  h: m.hskMin,
  s: m.singleIds,
  w: m.wordCount,
  p: m.pinyin || '',
  g: m.gloss || '',
}));

const out = `// AUTO-GENERATED by scripts/build-char-frequency.mjs — do not edit by hand.
// HSK 1–3 unique characters ordered by modern Chinese frequency (Rime essay).
// Source: https://github.com/rime/rime-essay · ${new Date().toISOString().slice(0, 10)}
// ${list.length} chars · ${all.length} entries · ${totalTokens} tokens

const _RAW = ${JSON.stringify(list)};
export const CHAR_TOTAL = ${list.length};
export const CHAR_TOKEN_TOTAL = ${totalTokens};
export const VOCAB_ENTRY_TOTAL = ${all.length};
export const COVERAGE_CURVE = ${JSON.stringify(COVERAGE_CURVE)};
export const WORD_COVERAGE_CURVE = ${JSON.stringify(WORD_COVERAGE_CURVE)};

/** Expanded list: { char, rank, hskMin, singleIds, wordCount, pinyin, gloss } */
export const CHAR_LIST = _RAW.map((x) => ({
  char: x.c,
  rank: x.r,
  hskMin: x.h,
  singleIds: x.s,
  wordCount: x.w,
  pinyin: x.p,
  gloss: x.g,
}));

export const CHAR_BY_GLYPH = Object.fromEntries(CHAR_LIST.map((c) => [c.char, c]));
`;

const dest = path.join(root, 'src/constants/charFrequency.js');
fs.writeFileSync(dest, out);
console.log(`Wrote ${dest} (${list.length} chars, ${(Buffer.byteLength(out) / 1024).toFixed(1)} KB)`);
console.log(`Top 30: ${list.slice(0, 30).map((x) => x.c).join('')}`);
console.log(`Token coverage @100: ${(COVERAGE_CURVE[100] * 100).toFixed(1)}%  @300: ${(COVERAGE_CURVE[300] * 100).toFixed(1)}%`);
