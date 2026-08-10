/**
 * sentence-tiles.mjs — shared Sentence-Builder tokenization for build-time scripts.
 *
 * The Sentence Builder drill turns a sentence into word TILES. Any offline script
 * that reasons about those tiles (generate-alt-orders, validate-alt-orders) must
 * tokenize EXACTLY the way the runtime does, or the static data it emits will not
 * line up with what the learner actually sees.
 *
 * So we do not reimplement segmentation here — we load the real
 * src/utils/segmentSentence.js. That module can't be `import`ed directly from plain
 * Node because it pulls src/constants/vocabData.js, which does a bare
 * `import HSK1 from '../data/vocab-hsk1.json'` (Vite-only; Node needs
 * `with { type: 'json' }`). We therefore read the source, drop that single import
 * line, and evaluate it as a data: module. The lookup table is always passed
 * explicitly, so the stubbed-out defaults are never reached.
 *
 * If segmentSentence.js ever grows a second import or changes shape, the sanity
 * check at the bottom of loadSegmenter() throws loudly rather than silently
 * diverging from the runtime.
 */

import { readFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
export const ROOT = resolve(__dirname, '../..');

/** The real runtime segmentSentence(), loaded without its Vite-only JSON import. */
async function loadSegmenter() {
  const src = readFileSync(resolve(ROOT, 'src/utils/segmentSentence.js'), 'utf-8');
  const stripped = src.replace(
    /^import\s+\{[^}]*\}\s+from\s+'\.\.\/constants\/vocabData\.js';\s*$/m,
    "const HANZI_TO_IDS = {}; const VOCAB_BY_ID = {};",
  );
  if (stripped === src) {
    throw new Error('sentence-tiles: could not stub the vocabData import in segmentSentence.js — the module shape changed.');
  }
  if (/^\s*import\s/m.test(stripped)) {
    throw new Error('sentence-tiles: segmentSentence.js gained a new import — update this shim.');
  }
  const mod = await import('data:text/javascript;base64,' + Buffer.from(stripped, 'utf-8').toString('base64'));
  if (typeof mod.segmentSentence !== 'function') {
    throw new Error('sentence-tiles: segmentSentence export missing.');
  }
  return mod.segmentSentence;
}

/**
 * Vocab surface form → meaning ids, mirroring ALL_VOCAB's `hsk <= 3` filter in
 * src/constants/vocabData.js (HSK 0 supplementary words count; HSK 4+ do not).
 */
export function buildHanziToIds(vocab) {
  const map = {};
  for (const v of vocab) {
    if ((v.hsk ?? 0) > 3) continue;
    (map[v.hanzi] ||= []).push(v.id);
  }
  return map;
}

export function loadVocab() {
  return JSON.parse(readFileSync(resolve(ROOT, 'src/hsk-vocabulary.json'), 'utf-8'));
}

export function loadSentences() {
  return JSON.parse(readFileSync(resolve(ROOT, 'src/example-sentences.json'), 'utf-8'));
}

/**
 * Build a tile-extractor that applies the EXACT eligibility gate
 * sentenceBuilderSample() uses in src/minimal/Study.jsx (~L1037):
 *   - no `unknown` (out-of-vocab) tokens,
 *   - 3–8 word tokens,
 *   - punctuation trailing only (no word token after the first punct).
 * Returns { tiles, trailing } for an eligible sentence, or null.
 */
export async function makeTiler() {
  const segmentSentence = await loadSegmenter();
  const hanziToIds = buildHanziToIds(loadVocab());
  return function sentenceTiles(zh) {
    if (!zh) return null;
    const tokens = segmentSentence(zh, hanziToIds);
    if (tokens.some(t => t.type === 'unknown')) return null;
    const wordTokens = tokens.filter(t => t.type === 'word');
    if (wordTokens.length < 3 || wordTokens.length > 8) return null;
    const firstPunct = tokens.findIndex(t => t.type === 'punct');
    if (firstPunct !== -1 && tokens.slice(firstPunct).some(t => t.type === 'word')) return null;
    const trailing = tokens.filter(t => t.type === 'punct').map(t => t.text).join('');
    return { tiles: wordTokens.map(t => t.text), trailing };
  };
}
