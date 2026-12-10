// The shared "are these two English meanings clearly different?" rule.
//
// Every multiple-choice question whose OPTIONS render as English glosses
// (Word listening, In context, mock-exam pick-meaning, placement check) must
// offer options a learner can tell apart. A "wrong" option that is secretly
// another way of saying the answer makes the card unanswerable — the reported
// case was 好久 with "a long time" next to "long ago" (and 早已 "long since").
//
// Discrimination drills that deliberately TEACH a contrast (look-alikes,
// confusables, collocation, register) do not use this rule for their foils.
//
// Kept free of React and the Study runner so plain .js builders (mockExam.js)
// and small screens (PlacementCheck) can share it. Its one data import is the
// boot vocab index (vocabData.js) for the antonym pairs below.
// Study.jsx re-exports glossFamilyId / isNearSynonymGloss;
// drillCards.jsx re-exports isAmbiguousMeaningFoil / compileGlossBlock.

import { ANTONYM_MAP, VOCAB_BY_ID } from '../constants/vocabData.js';

// ── Near-synonym families ────────────────────────────────────────────────────
// When two glosses could both be honest answers (glad / happy, learn / study),
// the card is unanswerable without extra context — so those pairs are not foils
// of each other. Also used by pick-the-character (Study.jsx
// isAmbiguousCharPickFoil). Members are matched against the PRIMARY gloss (text
// before the first comma / semicolon / paren). A single-word member matches a
// token; a multi-word member matches that exact run of tokens ("long ago" in
// "long ago", not "long" alone). A gloss belongs to the lowest-numbered family
// any of its single-word members hits, plus any family whose phrase it contains.
const NEAR_SYNONYM_GROUPS = [
  ['learn', 'study', 'studies'],
  ['change', 'correct', 'revise', 'alter', 'modify'],
  ['look', 'see', 'watch', 'read'],
  ['speak', 'say', 'talk', 'tell'],
  ['think', 'feel', 'believe'],
  ['want', 'need', 'wish'],
  ['big', 'large', 'great'],
  ['small', 'little'],
  ['good', 'fine', 'well'],
  ['come', 'arrive'],
  ['go', 'leave'],
  ['buy', 'purchase'],
  ['know', 'understand'],
  ['work', 'job'],
  ['friend', 'buddy'],
  // Emotion / evaluation — the reported glad vs happy trap on In-context.
  ['happy', 'glad', 'joyful', 'pleased', 'cheerful', 'delighted', 'joy'],
  ['sad', 'unhappy', 'upset', 'sorrow'],
  ['beautiful', 'pretty', 'handsome', 'lovely'],
  ['like', 'love', 'enjoy', 'fond'],
  ['fast', 'quick', 'rapid', 'quickly'],
  ['slow', 'slowly'],
  ['begin', 'start'],
  ['finish', 'end', 'complete', 'over'],
  ['help', 'assist'],
  ['return', 'back'],
  ['live', 'reside', 'dwell'],
  ['eat', 'meal', 'food'],
  ['drink', 'beverage'],
  ['sleep', 'rest'],
  ['buy', 'purchase', 'shop'],
  ['make', 'do', 'produce'],
  ['use', 'utilize', 'utilise'],
  ['many', 'much', 'lots'],
  ['few', 'little'],
  ['old', 'aged'],
  ['new', 'fresh'],
  ['cold', 'chilly', 'cool'],
  ['hot', 'warm', 'heat'],
  // Time words — near-equivalents that share no token. Appended (not inserted)
  // so every gloss that already had a family keeps the same one.
  // 已经 already / 早就 long ago / 早已 long since.
  ['already', 'long ago', 'long since', 'ages ago'],
  // 半天 a long while / 好久 a long time — "a while" reads the same in English.
  ['long time', 'long while', 'a while', 'for ages', 'ages'],
  // 马上 right away / 立刻 immediately / 快 soon.
  ['immediately', 'right away', 'at once', 'instantly', 'soon', 'shortly'],
  // 刚才 just now / 最近 recently.
  ['just now', 'recently', 'lately', 'a moment ago'],
  // 现在 now / 目前 currently.
  ['now', 'currently', 'presently', 'at present', 'nowadays', 'at the moment', 'at this moment'],
  // 一直 always / 永远 forever.
  ['always', 'forever', 'all along', 'constantly'],
  // 常常 often / 平时 usually / 通常 usually.
  ['often', 'usually', 'frequently', 'normally', 'generally', 'regularly'],
  // 以前 before / 从前 formerly.
  ['previously', 'formerly', 'in the past', 'before'],
  // Degree / quantity: 一点儿 a little (amount) / 有点儿 a bit / 有点 a little /
  // 稍微 slightly / 一点点 a tiny bit. The reported "a bit" vs "a little" trap.
  ['a bit', 'a little', 'a little bit', 'a tiny bit', 'slightly', 'somewhat'],
  // 挺 quite / 相当 quite / 比较 relatively / 较 comparatively.
  ['quite', 'rather', 'fairly', 'relatively', 'comparatively'],
  // 很 / 非常 very / 真 really / 极了 extremely.
  ['very', 'really', 'extremely', 'truly'],
  // 一些 some / 几 several.
  ['some', 'several', 'a few'],
];

const FAMILY_BY_TOKEN = new Map();
const FAMILY_PHRASES = []; // [{ phrase: ' a b ', gi }]
NEAR_SYNONYM_GROUPS.forEach((group, gi) => {
  for (const member of group) {
    if (member.includes(' ')) {
      FAMILY_PHRASES.push({ phrase: ` ${member} `, gi });
    } else if (!FAMILY_BY_TOKEN.has(member)) {
      FAMILY_BY_TOKEN.set(member, gi);
    }
  }
});

const familyCache = new Map();

// Every family a gloss belongs to: the lowest-numbered family any single token
// hits (the original first-match rule, unchanged), plus every family whose
// multi-word phrase it contains. Phrases are added on top rather than competing
// on index, so "a little" stays with small/little AND joins "a bit".
function glossFamilies(english) {
  const key = String(english || '');
  const hit = familyCache.get(key);
  if (hit) return hit;
  // Primary gloss only: "a little (amount)" compares as "a little".
  const stem = key.toLowerCase().split(/[,;(]/)[0].trim();
  const tokens = stem.split(/[\s/-]+/).filter(Boolean);
  let first = -1;
  for (const t of tokens) {
    const gi = FAMILY_BY_TOKEN.get(t);
    if (gi !== undefined && (first < 0 || gi < first)) first = gi;
  }
  const fams = first >= 0 ? [first] : [];
  if (tokens.length > 1) {
    const joined = ` ${tokens.join(' ')} `;
    for (const { phrase, gi } of FAMILY_PHRASES) {
      if (!fams.includes(gi) && joined.includes(phrase)) fams.push(gi);
    }
  }
  fams.sort((a, b) => a - b);
  familyCache.set(key, fams);
  return fams;
}

function familiesMeet(a, b) {
  for (const f of a) if (b.includes(f)) return true;
  return false;
}

/** Lowest family index for a gloss, or -1 when it sits in none. */
export function glossFamilyId(english) {
  const fams = glossFamilies(english);
  return fams.length ? fams[0] : -1;
}

/** True when two English glosses share a near-synonym family. */
export function isNearSynonymGloss(a, b) {
  if (!a || !b) return false;
  return familiesMeet(glossFamilies(a), glossFamilies(b));
}

// ── Tokens ───────────────────────────────────────────────────────────────────
// Dropped before ANY comparison (subset or shared word).
const GLOSS_STOPWORDS = new Set([
  'a', 'an', 'the', 'to', 'of', 'for', 'with', 'by', 'in', 'on', 'at',
  'as', 'and', 'or', 'one', 'someone', 'something',
]);

// Words that carry no meaning of their own in a short gloss, so sharing one is
// not a clash: "get up" vs "get married", "take a bus" vs "take a photo",
// "measure word for books" vs "measure word for flat things", "see you" vs
// "thank you". Only used by the shared-content-word rule.
const LIGHT_WORDS = new Set([
  // be / have / do and other light verbs
  'be', 'is', 'are', 'am', 'was', 'were', 'been', 'being',
  'have', 'has', 'had', 'having', 'do', 'does', 'did', 'done', 'doing',
  'get', 'gets', 'got', 'make', 'makes', 'made', 'take', 'takes', 'took',
  'can', 'could', 'will', 'would', 'shall', 'should', 'may', 'might', 'must',
  // pronouns / determiners
  'i', 'me', 'my', 'you', 'your', 'he', 'him', 'his', 'she', 'her', 'it', 'its',
  'we', 'us', 'our', 'they', 'them', 'their', 'oneself', 'yourself', 'oneselves',
  'this', 'that', 'these', 'those', 'some', 'any', 'each', 'every', 'all',
  'sb', 'sth', 'somebody', 'anyone', 'anything', 'thing', 'things',
  // degree / negation / glue
  'very', 'really', 'quite', 'so', 'too', 'also', 'not', 'no', 'more', 'most',
  'from', 'into', 'than', 'about', 'if', 'but', 'etc', 's',
  // question words: "how much" / "how long" / "how old" are different questions
  'how', 'what', 'where', 'when', 'who', 'whom', 'whose', 'which', 'why',
  // grammar-meta frames ("measure word for …", "question particle")
  'measure', 'word', 'words', 'classifier', 'particle', 'marker', 'suffix',
  'prefix', 'used', 'indicate', 'indicates', 'indicating', 'expressing',
  'expresses', 'grammar', 'pattern', 'structure',
]);

// A gloss counts as SHORT when it has at most this many content words. Two
// short glosses that share a content word read as the same idea to a learner
// ("long time" / "long ago", "older brother" / "older sister"); in a longer
// gloss one shared word is incidental.
export const SHORT_GLOSS_MAX_CONTENT = 3;

function rawTokens(gloss) {
  return String(gloss || '')
    .toLowerCase()
    .replace(/[’]/g, "'")
    .replace(/\b(can|could|do|does|did|is|are|was|were|will|would|should|must|need)n['’]?t\b/g, '$1 not')
    .replace(/\bwon['’]?t\b/g, 'will not')
    .replace(/\bshan['’]?t\b/g, 'shall not')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter((t) => t && !GLOSS_STOPWORDS.has(t));
}

// Plural fold only, so "brothers" / "brother" match. Guarded against words
// whose final s is not a plural (bus, class, glass, news, yes, this…).
function stemToken(t) {
  if (t.length < 4 || !t.endsWith('s')) return t;
  if (/(ss|us|is|ous|ics|news|yes)$/.test(t)) return t;
  if (t.endsWith('ies') && t.length > 4) return `${t.slice(0, -3)}y`;
  return t.slice(0, -1);
}

function contentTokens(tokens) {
  const content = [];
  for (const t of tokens) {
    if (LIGHT_WORDS.has(t) || /^\d+$/.test(t)) continue;
    const s = stemToken(t);
    if (!content.includes(s)) content.push(s);
  }
  return content;
}

const profileCache = new Map();
const PROFILE_CACHE_MAX = 20000;

/**
 * Pre-tokenised view of a gloss, cached by string: every vocab gloss is
 * tokenised once per session no matter how many cards consider it.
 * - `tokens`: stopword-filtered tokens (the subset rule)
 * - `content`: de-duplicated, plural-folded meaning-bearing tokens (outside
 *   parentheses)
 * - `families`: near-synonym family ids (possibly empty)
 */
export function glossProfile(gloss) {
  const key = String(gloss || '');
  const hit = profileCache.get(key);
  if (hit) return hit;
  const tokens = rawTokens(key);
  // Content words come from the gloss proper, not its parenthetical
  // disambiguator: "red (color)" and "yellow (color)" are clearly different
  // options. A gloss that is ONLY a parenthetical ("(past tense)") keeps it.
  const bare = key.replace(/\([^)]*\)/g, ' ');
  let content = contentTokens(bare === key ? tokens : rawTokens(bare));
  if (!content.length) content = contentTokens(tokens);
  const profile = { tokens, content, families: glossFamilies(key) };
  if (profileCache.size >= PROFILE_CACHE_MAX) profileCache.clear();
  profileCache.set(key, profile);
  return profile;
}

function tokenSubset(a, b) {
  if (!a.length || !b.length || a.length > b.length) return false;
  for (const t of a) if (!b.includes(t)) return false;
  return true;
}

/** The content word two short glosses share, or null. */
export function sharedContentWord(pa, pb) {
  const a = pa.content;
  const b = pb.content;
  if (!a.length || !b.length) return null;
  if (Math.min(a.length, b.length) > SHORT_GLOSS_MAX_CONTENT) return null;
  for (const t of a) if (b.includes(t)) return t;
  return null;
}

// ── Opposites are good foils ─────────────────────────────────────────────────
// Two short glosses that share a word but differ by OPPOSITES are clearly
// distinguishable — east side / west side, older / younger sister, gold / silver
// medal, last / next time — and make good discrimination. The shared-word rule
// exempts them. Opposite word pairs come from the repo's antonym data
// (ANTONYM_MAP: the differing gloss words of each antonym pair, e.g. 大 big /
// 小 small) plus this explicit list for what that data doesn't spell out as
// single words: directions and sides, comparatives and ranks, before / after.
const EXPLICIT_OPPOSITES = [
  // directions / sides
  ['east', 'west'], ['north', 'south'], ['left', 'right'], ['front', 'back'],
  ['front', 'behind'], ['up', 'down'], ['above', 'below'], ['inside', 'outside'],
  ['top', 'bottom'], ['upstairs', 'downstairs'],
  // comparatives / ages / ranks
  ['older', 'younger'], ['elder', 'younger'], ['bigger', 'smaller'],
  ['higher', 'lower'], ['earlier', 'later'], ['longer', 'shorter'],
  ['gold', 'silver'], ['silver', 'bronze'], ['gold', 'bronze'],
  // before / after
  ['before', 'after'], ['last', 'next'], ['previous', 'next'], ['first', 'last'],
  ['yesterday', 'tomorrow'], ['past', 'future'],
];

const oppositeKey = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);
const EXPLICIT_OPPOSITE_KEYS = new Set(EXPLICIT_OPPOSITES.map(([a, b]) => oppositeKey(a, b)));
let derivedOpposites = null;
let derivedFromSize = -1;

// Antonym pairs from the vocab index, reduced to the one gloss word each side
// differs by. Rebuilt when ANTONYM_MAP grows (HSK 2/3 packs merge lazily).
function antonymWordKeys() {
  if (derivedOpposites && derivedFromSize === ANTONYM_MAP.size) return derivedOpposites;
  const keys = new Set();
  const primary = (en) => String(en || '').split(/[,;]/)[0];
  for (const [aId, others] of ANTONYM_MAP) {
    const a = VOCAB_BY_ID[aId];
    if (!a) continue;
    const ca = glossProfile(primary(a.english)).content;
    for (const bId of others || []) {
      const b = VOCAB_BY_ID[bId];
      if (!b) continue;
      const cb = glossProfile(primary(b.english)).content;
      const da = ca.filter((t) => !cb.includes(t));
      const db = cb.filter((t) => !ca.includes(t));
      if (da.length === 1 && db.length === 1) keys.add(oppositeKey(da[0], db[0]));
    }
  }
  derivedOpposites = keys;
  derivedFromSize = ANTONYM_MAP.size;
  return keys;
}

/** True when two gloss words are opposites (explicit list or antonym data). */
export function areOppositeWords(a, b) {
  if (!a || !b || a === b) return false;
  const k = oppositeKey(a, b);
  return EXPLICIT_OPPOSITE_KEYS.has(k) || antonymWordKeys().has(k);
}

// The content words the two glosses do NOT share pair up one-to-one as opposites.
function differsOnlyByOpposites(pa, pb) {
  const da = pa.content.filter((t) => !pb.content.includes(t));
  const db = pb.content.filter((t) => !pa.content.includes(t));
  if (!da.length || da.length !== db.length) return false;
  const left = [...db];
  for (const x of da) {
    const i = left.findIndex((y) => areOppositeWords(x, y));
    if (i < 0) return false;
    left.splice(i, 1);
  }
  return true;
}

function profilesClash(pa, pb) {
  if (familiesMeet(pa.families, pb.families)) return true;
  if (!pa.tokens.length || !pb.tokens.length) return false;
  if (tokenSubset(pa.tokens, pb.tokens) || tokenSubset(pb.tokens, pa.tokens)) return true;
  if (sharedContentWord(pa, pb) == null) return false;
  return !differsOnlyByOpposites(pa, pb);
}

/**
 * True when two English glosses are NOT clearly distinguishable as options in
 * the same meaning question. Symmetric. Any of:
 * - same near-synonym family (glad / happy, already / long since)
 * - one gloss's words contained in the other's (eat / eat a meal)
 * - two short glosses sharing a content word (long time / long ago,
 *   older brother / older sister, go out / go back) — UNLESS the words they
 *   differ by are opposites (east side / west side, last time / next time)
 */
export function isAmbiguousMeaningFoil(correctGloss, foilGloss) {
  if (!correctGloss || !foilGloss) return false;
  return profilesClash(glossProfile(correctGloss), glossProfile(foilGloss));
}

/**
 * True when `candidate` clashes with any gloss already on the card. Use this
 * when filling options one at a time: answer + foils so far.
 */
export function clashesWithAny(glosses, candidate) {
  if (!candidate) return false;
  const pc = glossProfile(candidate);
  for (const g of glosses) {
    if (g && profilesClash(glossProfile(g), pc)) return true;
  }
  return false;
}

/**
 * Pre-compiled block list for OTHER valid meanings of the prompt (same hanzi,
 * homophones). Deliberately narrower than isAmbiguousMeaningFoil — family or
 * word-subset only — because a block-list gloss is not on the card: it only
 * marks what would also be a correct answer.
 */
export function compileGlossBlock(glosses) {
  const prepared = [];
  const families = new Set();
  for (const gloss of glosses || []) {
    const p = glossProfile(gloss);
    prepared.push(p.tokens);
    for (const f of p.families) families.add(f);
  }
  return (english) => {
    const p = glossProfile(english);
    for (const f of p.families) if (families.has(f)) return true;
    if (!p.tokens.length) return false;
    for (const itemTokens of prepared) {
      if (!itemTokens.length) continue;
      if (tokenSubset(itemTokens, p.tokens) || tokenSubset(p.tokens, itemTokens)) return true;
    }
    return false;
  };
}
