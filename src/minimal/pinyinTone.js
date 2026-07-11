// Small pinyin tone utility for the Phonetics card.
// Parses the single tone mark in a syllable and lets us swap it for
// a different tone — used to generate a confusable wrong option.

const TONE_OF = {
  'ā': ['a', 1], 'á': ['a', 2], 'ǎ': ['a', 3], 'à': ['a', 4],
  'ē': ['e', 1], 'é': ['e', 2], 'ě': ['e', 3], 'è': ['e', 4],
  'ī': ['i', 1], 'í': ['i', 2], 'ǐ': ['i', 3], 'ì': ['i', 4],
  'ō': ['o', 1], 'ó': ['o', 2], 'ǒ': ['o', 3], 'ò': ['o', 4],
  'ū': ['u', 1], 'ú': ['u', 2], 'ǔ': ['u', 3], 'ù': ['u', 4],
  'ǖ': ['ü', 1], 'ǘ': ['ü', 2], 'ǚ': ['ü', 3], 'ǜ': ['ü', 4],
};

const APPLY = {
  a: [null, 'ā', 'á', 'ǎ', 'à'],
  e: [null, 'ē', 'é', 'ě', 'è'],
  i: [null, 'ī', 'í', 'ǐ', 'ì'],
  o: [null, 'ō', 'ó', 'ǒ', 'ò'],
  u: [null, 'ū', 'ú', 'ǔ', 'ù'],
  ü: [null, 'ǖ', 'ǘ', 'ǚ', 'ǜ'],
};

// Strip tone marks to base latin pinyin (lowercase). Two words with a small edit
// distance on their toneless pinyin are sound-confusable — that's what the
// listening-discrimination drill ("which word did you hear") uses to pick foils.
export function stripTones(pinyin) {
  let out = '';
  for (const ch of (pinyin || '')) {
    const m = TONE_OF[ch];
    out += m ? m[0] : ch;
  }
  return out.toLowerCase();
}

// Fold pinyin to a forgiving search key so a query matches regardless of tone
// marks, syllable spacing, or how the learner types ü. Drops tone marks
// (stripTones), removes spaces (vocab stores syllables run together, e.g.
// "shàngbān", but people type "shang ban"), and folds ü — and its common ASCII
// stand-in "v" — to plain "u". So "nihao", "ni hao" and "nǐhǎo" all reduce to
// "nihao", and "lv"/"lu" both reach "lü". Search-only: display keeps the real
// tone-marked pinyin.
export function foldPinyin(pinyin) {
  return stripTones(pinyin).replace(/[üv]/g, 'u').replace(/\s+/g, '');
}

// Find the single tone-marked vowel in a syllable and return { pos, vowel, tone }.
export function parseTone(pinyin) {
  for (let i = 0; i < pinyin.length; i++) {
    const m = TONE_OF[pinyin[i]];
    if (m) return { pos: i, vowel: m[0], tone: m[1] };
  }
  return { pos: -1, vowel: null, tone: 0 };
}

// Re-write the syllable with a different tone (1–4) on the same vowel.
export function applyTone(pinyin, newTone) {
  const { pos, vowel } = parseTone(pinyin);
  if (pos < 0 || !vowel || !APPLY[vowel] || !APPLY[vowel][newTone]) return pinyin;
  return pinyin.slice(0, pos) + APPLY[vowel][newTone] + pinyin.slice(pos + 1);
}

// Return the correct + a confusable wrong-tone option, or null if not possible
// (e.g. neutral tone, or no vowel found).
export function makeTonePair(correctPinyin) {
  const { tone } = parseTone(correctPinyin);
  if (!tone) return null;
  const others = [1, 2, 3, 4].filter(t => t !== tone);
  const wrongTone = others[Math.floor(Math.random() * others.length)];
  const wrong = applyTone(correctPinyin, wrongTone);
  if (wrong === correctPinyin) return null;
  return { correct: correctPinyin, wrong, correctTone: tone, wrongTone };
}

// Multi-syllable words — pick one syllable to swap. The pinyin field has no
// spaces, so we scan for tone marks: each tone mark is one syllable head.
// Returns null if can't construct a clean pair. `rng` (0..1) is injectable so the
// same swap can be produced deterministically — see makeMultiTonePairSeeded.
export function makeMultiTonePair(pinyin, rng = Math.random) {
  // Collect positions of tone marks
  const marks = [];
  for (let i = 0; i < pinyin.length; i++) {
    if (TONE_OF[pinyin[i]]) marks.push(i);
  }
  if (marks.length === 0) return null;
  // Pick a tone mark to swap
  const targetPos = marks[Math.floor(rng() * marks.length)];
  const [vowel, tone] = TONE_OF[pinyin[targetPos]];
  const others = [1, 2, 3, 4].filter(t => t !== tone);
  const newTone = others[Math.floor(rng() * others.length)];
  const newChar = APPLY[vowel][newTone];
  if (!newChar) return null;
  const wrong = pinyin.slice(0, targetPos) + newChar + pinyin.slice(targetPos + 1);
  if (wrong === pinyin) return null;
  return { correct: pinyin, wrong };
}

// Tiny deterministic string hash → a mulberry32 PRNG. Same seed ⇒ same stream, so
// a word always yields the SAME tone-foil in the drill and in the audio baker
// (scripts/generate-phonetics-audio.mjs) — the recording can't drift from what
// the card shows.
function seededRng(seedStr) {
  let h = 1779033703 ^ String(seedStr).length;
  for (let i = 0; i < String(seedStr).length; i++) {
    h = Math.imul(h ^ String(seedStr).charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// The ONE tone-foil the phonetics drill uses for a given word — deterministic on
// `seed` (the word id), so the runtime card and the pre-baked recording always
// agree. Returns { correct, wrong } or null (neutral-tone / no swappable vowel).
export function makeMultiTonePairSeeded(pinyin, seed) {
  return makeMultiTonePair(pinyin, seededRng(String(seed)));
}
