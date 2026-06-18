import { HANZI_TO_IDS, VOCAB_BY_ID } from '../constants/vocabData.js';

// ============================================================
// SENTENCE SEGMENTATION — greedy longest-match against the vocab
// ============================================================
// Splits a Chinese sentence into word tiles backed by vocab IDs.
// Shared by the Tales reader, Sentence Forge, and dictation drills.
//
// Token shape: { text, type: 'word' | 'punct' | 'unknown', vocabIds? }
//   word    — matched a vocab entry (vocabIds lists all meanings for the surface form)
//   punct   — punctuation/whitespace/latin, never a tile
//   unknown — a CJK character not in the vocabulary (out-of-vocab)

const CJK_RE = /[㐀-鿿豈-﫿]/;

const isCjk = (ch) => CJK_RE.test(ch);

// Longest vocab surface form, computed once per lookup table
const maxLenCache = new WeakMap();
const maxWordLen = (hanziToIds) => {
  if (!maxLenCache.has(hanziToIds)) {
    let max = 1;
    for (const key of Object.keys(hanziToIds)) {
      const len = [...key].length;
      if (len > max) max = len;
    }
    maxLenCache.set(hanziToIds, max);
  }
  return maxLenCache.get(hanziToIds);
};

export function segmentSentence(zh, hanziToIds = HANZI_TO_IDS) {
  const chars = [...(zh || '')]; // code points, not UTF-16 units
  const maxLen = maxWordLen(hanziToIds);
  const tokens = [];
  let i = 0;
  while (i < chars.length) {
    const ch = chars[i];
    if (!isCjk(ch)) {
      // Merge consecutive non-CJK chars into a single punct token
      const last = tokens[tokens.length - 1];
      if (last && last.type === 'punct') last.text += ch;
      else tokens.push({ text: ch, type: 'punct' });
      i++;
      continue;
    }
    let matched = null;
    for (let len = Math.min(maxLen, chars.length - i); len >= 1; len--) {
      const slice = chars.slice(i, i + len).join('');
      if (hanziToIds[slice]) { matched = slice; break; }
    }
    if (matched) {
      tokens.push({ text: matched, type: 'word', vocabIds: hanziToIds[matched] });
      i += [...matched].length;
    } else {
      tokens.push({ text: ch, type: 'unknown' });
      i++;
    }
  }
  return tokens;
}

// ── Sentence analysis: difficulty + coverage in one pass ──
// level: max HSK across matched words (a multi-meaning surface form counts as
// its easiest meaning). null when the sentence contains no vocab words.
export function analyzeSentence(zh, { hanziToIds = HANZI_TO_IDS, vocabById = VOCAB_BY_ID } = {}) {
  const tokens = segmentSentence(zh, hanziToIds);
  const words = tokens.filter(t => t.type === 'word');
  const unknown = tokens.filter(t => t.type === 'unknown').map(t => t.text);
  let level = null;
  for (const w of words) {
    const wordLevel = Math.min(...w.vocabIds.map(id => vocabById[id]?.hsk ?? Infinity));
    if (wordLevel !== Infinity && (level === null || wordLevel > level)) level = wordLevel;
  }
  return { tokens, words, unknown, level, fullyCovered: unknown.length === 0 };
}
