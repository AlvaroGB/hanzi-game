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

// ── Pinyin decomposition (Tone Gym / phonetics ledger) ───────────────────────
// Vocab pinyin is a single tone-marked string with no syllable spaces
// ("zhōngxuéshēng"). To diagnose *which phonetic element* a learner missed we
// split that string into syllables and each syllable into { initial, final,
// tone }. Pure, dependency-free, and validated against the whole vocab (see
// pinyinTone.test.js's parse-all smoke test).

// The 21 initials, longest first so the two-letter retroflexes win the match
// (zh/ch/sh before z/c/s/h). y and w are NOT initials — they are zero-initial
// glide spellings folded into the final by parseSyllable.
const INITIALS = ['zh', 'ch', 'sh', 'b', 'p', 'm', 'f', 'd', 't', 'n', 'l',
  'g', 'k', 'h', 'j', 'q', 'x', 'r', 'z', 'c', 's'];

// Rimes that are only valid AFTER a consonant initial (their zero-initial forms
// are spelled with y/w — see ZERO_SYLLABLES). Keeping these separate is what
// resolves the classic segmentation ambiguity: "fanguan" must be fan+guan, not
// fang+uan, because "uan" is not a standalone syllable.
const INITIAL_RIMES = new Set([
  'a', 'o', 'e', 'ai', 'ei', 'ao', 'ou', 'an', 'en', 'ang', 'eng', 'ong',
  'i', 'ia', 'ie', 'iao', 'iu', 'iou', 'ian', 'in', 'iang', 'ing', 'iong', 'io',
  'u', 'ua', 'uo', 'uai', 'ui', 'uei', 'uan', 'un', 'uen', 'uang',
  'ü', 'üe', 'üan', 'ün', 'ue', 'v', 've', 'van', 'vn',
]);

// Whole syllables valid with NO initial (bare vowels + the y/w glide spellings).
const ZERO_SYLLABLES = new Set([
  'a', 'o', 'e', 'ê', 'ai', 'ei', 'ao', 'ou', 'an', 'en', 'ang', 'eng', 'er',
  'yi', 'ya', 'ye', 'yao', 'you', 'yan', 'yin', 'yang', 'ying', 'yong', 'yo',
  'yu', 'yue', 'yuan', 'yun', 'yai',
  'wu', 'wa', 'wo', 'wai', 'wei', 'wan', 'wen', 'wang', 'weng',
]);

// Longest matching initial at the head of a toneless syllable, or '' (zero).
function matchInitial(base) {
  for (const ini of INITIALS) if (base.startsWith(ini)) return ini;
  return '';
}

// Is `base` (toneless, lowercase) a single valid pinyin syllable? With
// `allowErhua`, also accepts an erhua tail — "<valid syllable>r" (zhèr, wánr).
// Erhua is only enabled on a second pass so a genuine two-syllable word wins
// first: "dièr" (第二 dì+èr) must not be mis-read as die+r.
function isSyllableBase(base, allowErhua) {
  if (ZERO_SYLLABLES.has(base)) return true;
  const ini = matchInitial(base);
  if (ini && INITIAL_RIMES.has(base.slice(ini.length))) return true;
  if (allowErhua && base.length > 2 && base.endsWith('r') && isSyllableBase(base.slice(0, -1), false)) return true;
  return false;
}

// Greedy longest-first segmentation of a toneless chunk into syllable spans,
// backtracking so only a FULLY covering parse is accepted. Returns an array of
// [start, end) offsets (into `base`), or null if the chunk can't be covered.
// Longest-first + full-coverage backtracking is exactly the standard
// consonant-onset attachment rule: a trailing consonant is pulled into the next
// syllable's onset whenever the current split would otherwise strand it.
function segmentBase(base, allowErhua, offset = 0) {
  if (base === '') return [];
  const max = Math.min(base.length, 6);
  for (let len = max; len >= 1; len--) {
    if (!isSyllableBase(base.slice(0, len), allowErhua)) continue;
    const rest = segmentBase(base.slice(len), allowErhua, offset + len);
    if (rest) return [[offset, offset + len], ...rest];
  }
  return null;
}

// Two-pass: prefer a parse built only from real syllables; fall back to
// allowing an erhua -r tail only if the plain pass can't cover the chunk.
function segmentChunk(base) {
  return segmentBase(base, false) || segmentBase(base, true);
}

// Split an (unspaced, tone-marked) pinyin string into its syllables, keeping the
// original tone marks. Handles spaced / apostrophe / hyphen-joined entries
// (trims and splits on them first — "xiè xie", "nǚ'ér", "yīlù-píng'ān") and
// neutral-tone tails ("māma" → ["mā","ma"]). Never throws; if a chunk resists
// segmentation it is returned whole (surfaced by the parse-all smoke test).
export function splitPinyinSyllables(pinyin) {
  if (!pinyin) return [];
  const chunks = String(pinyin).split(/[^a-zA-Züêāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]+/).filter(Boolean);
  const out = [];
  for (const chunk of chunks) {
    const base = stripTones(chunk); // index-aligned with `chunk` (1:1 char swap)
    const spans = segmentChunk(base);
    if (spans) for (const [s, e] of spans) out.push(chunk.slice(s, e));
    else out.push(chunk); // last-resort: keep the chunk intact rather than fail
  }
  return out;
}

// Fold a zero-initial (y/w) or ü-spelled rime to its phonological final.
function normalizeRime(initial, rime) {
  let r = rime;
  if (initial === '') {
    if (r.startsWith('yi')) r = r.slice(1);            // yi→i, yin→in, ying→ing
    else if (r.startsWith('yu')) r = 'ü' + r.slice(2);  // yu→ü, yue→üe, yuan→üan, yun→ün
    else if (r.startsWith('y')) r = 'i' + r.slice(1);   // ya→ia, ye→ie, yao→iao, you→iou…
    else if (r === 'wu') r = 'u';                        // wu→u
    else if (r.startsWith('w')) r = 'u' + r.slice(1);    // wa→ua, wo→uo, wei→uei, wen→uen…
  } else if ((initial === 'j' || initial === 'q' || initial === 'x') && r.startsWith('u')) {
    r = 'ü' + r.slice(1);                                // ju→ü, jue→üe, juan→üan, jun→ün
  }
  return r;
}

// Decompose one syllable into { initial, final, tone }. Zero-initial syllables
// return initial:''. Erhua: a trailing bare 'r' (not the standalone 'er'/儿) is
// treated as an -r suffix and dropped from the final (yīdiǎnr → { i, ian, 1 });
// 'er'/'ér'/'èr' (儿/二) are kept intact.
export function parseSyllable(syl) {
  const { tone } = parseTone(syl);
  let base = stripTones(syl).replace(/v/g, 'ü'); // stripTones lowercases; accept ASCII v
  if (base.length > 2 && base.endsWith('r')) base = base.slice(0, -1); // erhua -r
  const initial = matchInitial(base);
  let rime = base.slice(initial.length);
  if (rime === '') return { initial: '', final: base, tone }; // e.g. a lone 'n' interjection
  rime = normalizeRime(initial, rime);
  return { initial, final: rime, tone };
}

/**
 * What separates two pinyin readings, for the one-line contrast under a sound /
 * tone discrimination answer ("Only the tones differ: liù vs liú").
 * Compares syllable by syllable via parseSyllable. Returns one of
 *   'same'    — identical readings
 *   'tones'   — same initials and finals, only tone(s) differ
 *   'initial' — only initial consonant(s) differ (tones may differ too)
 *   'final'   — only the final(s) differ (tones may differ too)
 *   'sounds'  — anything else (different syllable count, initial AND final…)
 * plus the English line key the card shows (translated via t()).
 */
export function soundContrast(aPinyin, bPinyin) {
  const a = splitPinyinSyllables(aPinyin || '');
  const b = splitPinyinSyllables(bPinyin || '');
  const keyFor = {
    same: 'Same sound',
    tones: 'Only the tones differ:',
    initial: 'Only the first sound differs:',
    final: 'Only the vowel sound differs:',
    sounds: 'The sounds differ:',
  };
  let kind;
  if (!a.length || a.length !== b.length) kind = 'sounds';
  else {
    let ini = false; let fin = false; let tone = false;
    for (let i = 0; i < a.length; i++) {
      const x = parseSyllable(a[i]);
      const y = parseSyllable(b[i]);
      if (x.initial !== y.initial) ini = true;
      if (x.final !== y.final) fin = true;
      if ((x.tone || 0) !== (y.tone || 0)) tone = true;
    }
    if (!ini && !fin) kind = tone ? 'tones' : 'same';
    else if (ini && !fin) kind = 'initial';
    else if (fin && !ini) kind = 'final';
    else kind = 'sounds';
  }
  return { kind, key: keyFor[kind] };
}
