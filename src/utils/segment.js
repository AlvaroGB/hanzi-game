// ── Sentence Bloom — word segmentation + knowledge tagging ───────────────────
// Greedy longest-match Chinese word segmentation against a gloss dictionary,
// tagging each word by what the learner knows: the seed they're growing, words
// they've already studied, and — for everything else — words that aren't theirs
// yet, all surfaced as "new". The Bloom UI uses this to (a) light up the
// learner's own vocabulary inside the sentence, (b) light up every word they
// don't yet know as new, (c) let them tap any word for a gloss, and (d) show how
// much of the sentence they can already read.
//
// Pure — the dictionary and known-set are passed in, so it unit-tests without
// React, localStorage, or vocab imports.

const MAX_WORD_LEN = 4; // longest entries in HSK 1–3 are 4 chars

// Punctuation & symbols — quotes (straight, curly, fullwidth ＂), brackets,
// dashes, CJK marks 。，、 and everything else in Unicode's punctuation/symbol
// classes. Tokenised but never a learnable word. We use the Unicode classes
// rather than a hand-listed glyph set so new quote/bracket variants can't slip
// through and get highlighted as vocabulary (e.g. a stray " surfacing as "new").
const PUNCT = /[\p{P}\p{S}]/u;

export function isPunct(ch) {
  return PUNCT.test(ch);
}

// CJK ideographs — the only characters that can form a learnable HSK word.
// Anything outside this (punctuation, latin, digits, emoji) is never a word.
const HANZI = /[㐀-鿿豈-﫿\u{20000}-\u{2FA1F}]/u;

export function isHanzi(ch) {
  return HANZI.test(ch);
}

/**
 * Segment a Chinese sentence into typed tokens.
 * @param {string} hanzi                full sentence (Chinese chars + punctuation)
 * @param {object} opts
 * @param {Map<string,{py,en}>} opts.dict  glossable words → {py, en} (e.g. all HSK vocab)
 * @param {Set<string>|string[]} opts.known  hanzi the learner has studied
 * @param {string} [opts.seed]            the seed word being grown (always present)
 * @param {Array<{zh,py,en}>} [opts.newWords]  words this step introduced
 * @returns {Array<Token>} where Token =
 *   { text, start, kind:'word'|'punct'|'space',
 *     status?:'seed'|'known'|'new', gloss?:{py,en}|null }
 */
export function segmentSentence(hanzi, { dict, known, seed, newWords } = {}) {
  const text = typeof hanzi === 'string' ? hanzi : '';
  const D = dict instanceof Map ? dict : new Map();
  const knownSet = known instanceof Set ? known : new Set(known || []);
  // Only entries containing a real Chinese character can be words — drop any
  // punctuation-only "word" the model occasionally emits (e.g. {zh:'"'}), so it
  // can never enter the match dictionary and surface as new vocabulary.
  const newMap = new Map(
    (newWords || [])
      .filter(w => w && typeof w.zh === 'string' && [...w.zh].some(isHanzi))
      .map(w => [w.zh, w]),
  );

  const tokens = [];
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    if (/\s/.test(ch)) { tokens.push({ text: ch, start: i, kind: 'space' }); i += 1; continue; }
    if (isPunct(ch)) { tokens.push({ text: ch, start: i, kind: 'punct' }); i += 1; continue; }

    // Greedy longest match against the union of dict ∪ newWords ∪ seed.
    let matched = null;
    const maxLen = Math.min(MAX_WORD_LEN, text.length - i);
    for (let len = maxLen; len >= 1; len -= 1) {
      const sub = text.slice(i, i + len);
      if (D.has(sub) || newMap.has(sub) || sub === seed) { matched = sub; break; }
    }
    if (!matched) {
      // A character we couldn't place. Only real Chinese characters are words;
      // a stray symbol/latin/digit is tokenised but never learnable, so it can't
      // be highlighted or surfaced as "new".
      if (!isHanzi(ch)) { tokens.push({ text: ch, start: i, kind: 'punct' }); i += 1; continue; }
      matched = ch; // an out-of-vocab Chinese character — emit it alone as a word
    }

    const newEntry = newMap.get(matched);
    const gloss = newEntry ? { py: newEntry.py || '', en: newEntry.en || '' } : (D.get(matched) || null);

    // Status reflects what the LEARNER actually knows — nothing else. The seed
    // they're growing, words they've already studied, and for EVERYTHING else
    // "new": any word not in their known set is unfamiliar, so we always surface
    // and highlight it, rather than trusting the model's short "newWords" list to
    // have flagged every unknown word (it routinely misses some). Known first;
    // anything that isn't known or the seed is new. (newWords still enriches the
    // gloss for words that fall outside the HSK 1–3 dictionary.)
    let status;
    if (matched === seed) status = 'seed';
    else if (knownSet.has(matched)) status = 'known';
    else status = 'new';

    tokens.push({ text: matched, start: i, kind: 'word', status, gloss });
    i += matched.length;
  }
  return tokens;
}

/**
 * Reading-comprehension stats for a segmented sentence: how many of its words the
 * learner can already read (the seed + studied words), versus the total.
 * @param {Array<Token>} tokens
 * @returns {{ known:number, total:number, fresh:number, pct:number }}
 */
export function readingStats(tokens) {
  let known = 0, total = 0, fresh = 0;
  for (const t of tokens) {
    if (t.kind !== 'word') continue;
    total += 1;
    if (t.status === 'seed' || t.status === 'known') known += 1;
    if (t.status === 'new') fresh += 1;
  }
  return { known, total, fresh, pct: total ? Math.round((known / total) * 100) : 0 };
}
