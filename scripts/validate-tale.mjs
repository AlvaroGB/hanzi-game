// Validate a tale's Chinese against the HSK 1–3 vocab the app actually ships.
// Mirrors src/utils/segmentSentence.js (greedy longest-match) and the
// HANZI_TO_IDS build in src/constants/vocabData.js. Reports out-of-vocab
// characters (which render as dead "unknown" tiles and never count toward an
// unlock) plus unique-word count and the max HSK level touched.
//
// Usage:
//   node scripts/validate-tale.mjs            → validate every story in stories.json
//   node scripts/validate-tale.mjs <id>       → validate one story by id
//   echo '<zh line>' | node scripts/validate-tale.mjs --stdin

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const VOCAB = JSON.parse(readFileSync(join(root, 'src/hsk-vocabulary.json'), 'utf8'))
  .filter(v => v.hsk <= 3);

const HANZI_TO_IDS = {};
const HSK_OF = {};
for (const v of VOCAB) {
  if (!HANZI_TO_IDS[v.hanzi]) HANZI_TO_IDS[v.hanzi] = [];
  HANZI_TO_IDS[v.hanzi].push(v.id);
  HSK_OF[v.hanzi] = Math.min(HSK_OF[v.hanzi] ?? 9, v.hsk);
}
let MAX_LEN = 1;
for (const k of Object.keys(HANZI_TO_IDS)) MAX_LEN = Math.max(MAX_LEN, [...k].length);

const CJK_RE = /[㐀-鿿豈-﫿]/;

function segment(zh) {
  const chars = [...(zh || '')];
  const out = [];
  let i = 0;
  while (i < chars.length) {
    const ch = chars[i];
    if (!CJK_RE.test(ch)) { i++; continue; }
    let matched = null;
    for (let len = Math.min(MAX_LEN, chars.length - i); len >= 1; len--) {
      const slice = chars.slice(i, i + len).join('');
      if (HANZI_TO_IDS[slice]) { matched = slice; break; }
    }
    if (matched) { out.push({ text: matched, type: 'word' }); i += [...matched].length; }
    else { out.push({ text: ch, type: 'unknown' }); i++; }
  }
  return out;
}

function analyze(story) {
  const words = new Set();
  const unknown = new Set();
  let maxHsk = 0;
  for (const line of story.sentences) {
    for (const tok of segment(line.zh)) {
      if (tok.type === 'word') { words.add(tok.text); maxHsk = Math.max(maxHsk, HSK_OF[tok.text] || 0); }
      else unknown.add(tok.text);
    }
  }
  return { lines: story.sentences.length, uniqueWords: words.size, maxHsk, unknown: [...unknown] };
}

const arg = process.argv[2];

if (arg === '--stdin') {
  const zh = readFileSync(0, 'utf8').trim();
  const r = analyze({ sentences: zh.split('\n').map(l => ({ zh: l })) });
  console.log(JSON.stringify(r, null, 2));
  process.exit(r.unknown.length ? 1 : 0);
}

const stories = JSON.parse(readFileSync(join(root, 'src/stories.json'), 'utf8'));
const list = arg ? stories.filter(s => s.id === arg) : stories;
let bad = 0;
for (const s of list) {
  const r = analyze(s);
  const flag = r.unknown.length ? '✗' : (r.maxHsk > (s.hsk || 3) ? '!' : '✓');
  if (r.unknown.length) bad++;
  console.log(
    `${flag} ${s.id.padEnd(16)} HSK${s.hsk}  ${String(r.lines).padStart(2)} lines  ` +
    `${String(r.uniqueWords).padStart(3)} words  maxHSK=${r.maxHsk}` +
    (r.unknown.length ? `  OOV: ${r.unknown.join(' ')}` : '') +
    (r.maxHsk > (s.hsk || 3) ? `  (uses HSK${r.maxHsk} words above its tag)` : '')
  );
}
process.exit(bad ? 1 : 0);
