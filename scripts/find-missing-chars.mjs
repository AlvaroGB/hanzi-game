#!/usr/bin/env node
/**
 * Find characters preventing 100% WORD_BREAKDOWN coverage.
 */
import { readFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');

const vocab = JSON.parse(readFileSync(resolve(ROOT, 'src/hsk-vocabulary.json'), 'utf-8'));

// Build charMeanings the same way generate-breakdowns does (step 1 only, no overrides/supplement)
const charMeanings = {};
vocab.forEach(w => {
  if (w.hanzi.length === 1 && !charMeanings[w.hanzi]) {
    let eng = w.english.split(/[;,]/)[0].trim();
    eng = eng.replace(/^to /, '').replace(/^\(.*?\)\s*/, '');
    if (eng.length > 18) eng = eng.slice(0, 18);
    charMeanings[w.hanzi] = eng;
  }
});

// Read the current WORD_BREAKDOWN from HanziSamurai.jsx
const jsx = readFileSync(resolve(ROOT, 'src/HanziSamurai.jsx'), 'utf-8');
const bdStart = jsx.indexOf("const WORD_BREAKDOWN = {");
const bdEnd = jsx.indexOf("};", bdStart) + 2;
const bdBlock = jsx.slice(bdStart, bdEnd);

const multi = vocab.filter(w => w.hanzi.length >= 2);
const missingWords = [];

for (const w of multi) {
  // Check if this word is already in the breakdown
  if (bdBlock.includes("'" + w.hanzi + "'")) continue;
  const missing = [...w.hanzi].filter(ch => ch !== '儿' && !charMeanings[ch]);
  missingWords.push({ hanzi: w.hanzi, english: w.english, missingChars: missing });
}

// Group by missing character
const charToWords = {};
for (const w of missingWords) {
  for (const ch of w.missingChars) {
    if (!charToWords[ch]) charToWords[ch] = [];
    charToWords[ch].push(w.hanzi + '(' + w.english + ')');
  }
}

// Sort by frequency
const sorted = Object.entries(charToWords).sort((a, b) => b[1].length - a[1].length);
console.log(`Missing words: ${missingWords.length}`);
console.log(`Missing unique chars: ${sorted.length}`);
console.log(`\nAll missing chars (sorted by frequency):\n`);

const additions = {};
for (const [ch, words] of sorted) {
  console.log(`  '${ch}': '???',  // ${words.length} words: ${words.slice(0, 4).join(', ')}`);
  additions[ch] = words.length;
}

console.log(`\nAdd these ${sorted.length} chars to SUPPLEMENT in generate-breakdowns.mjs for 100% coverage.`);
