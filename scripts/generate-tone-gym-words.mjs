#!/usr/bin/env node
// Builds src/constants/toneGymWords.json: for every Tone Gym syllable id, the
// app-bank (HSK 0–3) single-syllable words that SOUND exactly like it (same tone-marked
// pinyin). Tone Gym uses this to label each option as a real word (hanzi +
// short meaning) or "sound only" (no HSK 1–3 word has that sound).
//
// Static + tiny on purpose: the live vocab bank lazy-loads HSK 2/3, and Tone
// Gym must not pull ~400 KB of vocabulary just to label a few tiles.
//
// Ranking per syllable (best first):
//   1. the syllable's own audio-source character, when it is an HSK 1–3 word
//   2. ordinary content glosses before meta glosses ("measure word for …",
//      particles, "(literary …)")
//   3. lower HSK level first
// The app then prefers a candidate the learner has already studied.
//
// Run: node scripts/generate-tone-gym-words.mjs   (re-run after vocab edits)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SYLLABLES, TONE_PAIRS } from '../src/constants/toneDrills.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const vocab = [1, 2, 3].flatMap((l) => JSON.parse(
  fs.readFileSync(path.join(ROOT, `src/data/vocab-hsk${l}.json`), 'utf8'),
)).filter((v) => v.hsk >= 0 && v.hsk <= 3); // hsk 0 = the app's starter words (same bank)

const norm = (s) => String(s || '').normalize('NFC').toLowerCase().replace(/\s+/g, '');
const META_RE = /measure word|particle|suffix|prefix|classifier|literary|^\(/i;
const MAX = 4;

const syllables = {};
for (const [id, syl] of Object.entries(SYLLABLES)) {
  const want = norm(syl.pinyin);
  const seen = new Set();
  const matches = vocab
    .filter((v) => [...v.hanzi].length === 1 && norm(v.pinyin) === want && v.english)
    .filter((v) => (seen.has(v.id) ? false : (seen.add(v.id), true)))
    .sort((a, b) => (
      (a.hanzi === syl.hanzi ? 0 : 1) - (b.hanzi === syl.hanzi ? 0 : 1)
      || (META_RE.test(a.english) ? 1 : 0) - (META_RE.test(b.english) ? 1 : 0)
      || a.hsk - b.hsk
    ))
    .slice(0, MAX)
    .map((v) => ({ id: v.id, hanzi: v.hanzi, english: v.english, ...(v.spanish ? { spanish: v.spanish } : {}), hsk: v.hsk }));
  if (matches.length) syllables[id] = matches;
}

// Tone-pair words (你好, 老师 …): the heard word's own vocab entry, matched by
// hanzi + pinyin, so the reveal can show its meaning on the correct pattern tile.
const pairs = {};
for (const w of TONE_PAIRS) {
  const hits = vocab.filter((v) => v.hanzi === w.hanzi && v.english);
  const exact = hits.filter((v) => norm(v.pinyin) === norm(w.pinyin));
  const best = [...(exact.length ? exact : hits)]
    .sort((a, b) => (META_RE.test(a.english) ? 1 : 0) - (META_RE.test(b.english) ? 1 : 0) || a.hsk - b.hsk)[0];
  if (best) pairs[w.id] = { id: best.id, hanzi: best.hanzi, english: best.english, ...(best.spanish ? { spanish: best.spanish } : {}), hsk: best.hsk };
}
const out = { syllables, pairs };

const dest = path.join(ROOT, 'src/constants/toneGymWords.json');
fs.writeFileSync(dest, JSON.stringify(out, null, 1) + '\n');
const total = Object.keys(SYLLABLES).length;
console.log(`toneGymWords: ${Object.keys(syllables).length}/${total} syllables are words, ${Object.keys(pairs).length}/${TONE_PAIRS.length} pair words glossed → ${path.relative(ROOT, dest)}`);
