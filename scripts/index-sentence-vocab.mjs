// ============================================================
// index-sentence-vocab.mjs — comprehensible-input sentence index
// ============================================================
// Offline build step. Precomputes, for every example sentence, WHICH
// vocabulary meaning-IDs its Chinese text contains, so the drill scorer
// can later prefer sentences made almost entirely of words the learner
// has already studied (comprehensible input, i+1).
//
// ── What it does ──────────────────────────────────────────────
//   1. Loads src/example-sentences.json (headword → [{ zh, py, en, spanish }])
//      and src/hsk-vocabulary.json (array of meaning entries).
//   2. Builds the SAME in-vocab lookup the runtime uses: only entries with
//      hsk <= 3 count as "known" (mirrors ALL_VOCAB in src/constants/vocabData.js;
//      HSK 0 supplementary words count, HSK 4+ do not). Words above HSK 3
//      therefore never match and are counted as unknown tokens.
//   3. Segments each sentence's `zh` with greedy longest-match over the vocab
//      hanzi surface forms (longest word wins at each position; skips
//      punctuation / non-CJK). This mirrors segmentSentence() in
//      src/utils/segmentSentence.js — kept inline here so the script stays a
//      dependency-free plain-Node module (the runtime imports JSON via Vite;
//      Node would need import attributes).
//   4. MEANING-BASED IDs: a hanzi surface form can map to several meaning-IDs
//      (e.g. 坏 → ["坏","坏_broken"]). We include ALL matching IDs for a form.
//      The runtime intersects this list with the learner's srsMap, so
//      over-inclusion is correct: knowing ANY sense of a hanzi lets you read it.
//
// ── Output: src/constants/sentence-vocab.json ─────────────────
// Compact, ships to the client. Shape:
//   {
//     "v": 1,                       // format version
//     "s": {                        // sentence key → [ ids[], unknownCount ]
//       "中学生|0": [["中学生","是_be","他"], 0],
//       "中学生|1": [["这些","中学生","在_progressive", ...], 0]
//     }
//   }
//   • Sentence key = "<headword>|<index>" where <headword> is the
//     example-sentences.json object key (a hanzi OR a meaning-ID for split
//     words, e.g. "坏_broken") and <index> is the 0-based position in that
//     headword's sentence array. This composite key is deterministic and
//     stable as long as sentence ordering within a headword is stable.
//   • Value is a 2-tuple: [ vocabIds, unknownCount ]
//       vocabIds     — DEDUPED, ORDER-OF-APPEARANCE list of matched meaning-IDs
//                       (may include several IDs for one surface form).
//       unknownCount — number of CJK tokens NOT matched to any HSK 1–3 word
//                       (out-of-vocab chars incl. HSK 4+). The scorer uses
//                       this to penalize sentences with unknown words.
//
// Consumers should use src/utils/sentenceVocab.js, which lazy-imports this
// file and exposes sentenceKey()/getSentenceVocab() helpers.
//
// Run: npm run index:sentence-vocab
// ============================================================

import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const loadJson = async (relPath) =>
  JSON.parse(await readFile(path.join(rootDir, relPath), 'utf8'));

// CJK ranges — mirrors CJK_RE in src/utils/segmentSentence.js.
const CJK_RE = /[㐀-鿿豈-﫿]/;
const isCjk = (ch) => CJK_RE.test(ch);

// Max HSK level that counts as "known" vocabulary. Must match
// ALL_VOCAB's `v.hsk <= 3` filter in src/constants/vocabData.js.
const MAX_HSK = 3;

function buildHanziToIds(vocab) {
  const hanziToIds = Object.create(null);
  for (const v of vocab) {
    if (v.hsk > MAX_HSK) continue; // HSK 4+ is out of scope → not "known"
    (hanziToIds[v.hanzi] ||= []).push(v.id);
  }
  let maxLen = 1;
  for (const key of Object.keys(hanziToIds)) {
    const len = [...key].length;
    if (len > maxLen) maxLen = len;
  }
  return { hanziToIds, maxLen };
}

// Greedy longest-match segmentation. Returns { ids, unknownCount }:
//   ids          — deduped, order-of-appearance matched meaning-IDs
//   unknownCount — CJK tokens with no vocab match
// Mirrors segmentSentence() in src/utils/segmentSentence.js.
function indexSentence(zh, hanziToIds, maxLen) {
  const chars = [...(zh || '')]; // iterate code points, not UTF-16 units
  const ids = [];
  const seen = new Set();
  let unknownCount = 0;
  let i = 0;
  while (i < chars.length) {
    const ch = chars[i];
    if (!isCjk(ch)) {
      i++; // punctuation / latin / whitespace — never a token
      continue;
    }
    let matched = null;
    for (let len = Math.min(maxLen, chars.length - i); len >= 1; len--) {
      const slice = chars.slice(i, i + len).join('');
      if (hanziToIds[slice]) {
        matched = slice;
        break;
      }
    }
    if (matched) {
      for (const id of hanziToIds[matched]) {
        if (!seen.has(id)) {
          seen.add(id);
          ids.push(id);
        }
      }
      i += [...matched].length;
    } else {
      unknownCount++;
      i++;
    }
  }
  return { ids, unknownCount };
}

async function main() {
  const [vocab, sentences] = await Promise.all([
    loadJson('src/hsk-vocabulary.json'),
    loadJson('src/example-sentences.json'),
  ]);

  const { hanziToIds, maxLen } = buildHanziToIds(vocab);

  const out = {};
  let sentenceCount = 0;
  let totalMatched = 0;
  let sentencesWithUnknown = 0;
  let totalUnknownTokens = 0;

  for (const [headword, list] of Object.entries(sentences)) {
    if (!Array.isArray(list)) continue;
    list.forEach((entry, idx) => {
      const { ids, unknownCount } = indexSentence(entry.zh, hanziToIds, maxLen);
      out[`${headword}|${idx}`] = [ids, unknownCount];
      sentenceCount++;
      totalMatched += ids.length;
      totalUnknownTokens += unknownCount;
      if (unknownCount > 0) sentencesWithUnknown++;
    });
  }

  const payload = { v: 1, s: out };
  const outRel = 'src/constants/sentence-vocab.json';
  // Single-line JSON keeps the shipped file compact.
  await writeFile(path.join(rootDir, outRel), JSON.stringify(payload), 'utf8');

  const bytes = Buffer.byteLength(JSON.stringify(payload), 'utf8');
  const kb = (bytes / 1024).toFixed(1);
  console.log(`Wrote ${outRel}`);
  console.log(`  sentences indexed:        ${sentenceCount}`);
  console.log(`  avg matched IDs/sentence: ${(totalMatched / sentenceCount).toFixed(2)}`);
  console.log(`  sentences w/ unknown tok: ${sentencesWithUnknown} (${((sentencesWithUnknown / sentenceCount) * 100).toFixed(1)}%)`);
  console.log(`  total unknown tokens:     ${totalUnknownTokens}`);
  console.log(`  file size:                ${bytes} bytes (${kb} KB)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
