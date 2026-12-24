// ============================================================
// mockExam.js — the pure, React-free HSK mock-exam engine
// ============================================================
// Owns everything about *what a mock exam is*: the per-level blueprint
// (sections, item counts, timers), deterministic item selection + generation,
// item grading, and scoring into a result blob. No React, no DOM, no audio —
// the Study/exam UI (phase 2) consumes this and renders/plays the items.
//
// DETERMINISM. `generateExam(level, seed)` is a pure function of (level, seed):
// the same seed yields a byte-identical exam. All randomness threads through a
// single seeded PRNG (mulberry32). The chosen seed is stored on the exam and
// echoed into the result blob so a sitting can be reproduced exactly.
//
// RENDERABILITY. Every item type has a builder that returns an item ONLY when
// the anchor word can host it with a valid answer + ≥3 distinct foils (or, for
// word-ordering, a vetted single-answer sentence). The gating predicates here
// are reimplemented locally (mirroring the ones around src/minimal/Study.jsx),
// deliberately NOT imported from Study.jsx, so this engine stands alone.
//
// SCOPE. HSK 1–3 only. Item pools are level-scoped: a word is eligible when its
// HSK level ≤ the exam level; a sentence is eligible only when it's *fully
// in-level* (max HSK of its constituent words ≤ the exam level, no out-of-vocab
// tokens). No word repeats as an anchor across the whole test.

import { ALL_VOCAB as vocabAll } from '../constants/vocabData.js';
import sentences from '../example-sentences.json';
import { VOCAB_BY_ID, ANTONYM_MAP, SYNONYM_MAP } from '../constants/vocabData.js';
import { NOUN_MW, NOUN_MW_ALSO_OK } from '../constants/measureWords.js';
import { isWordOnlyExample } from './redundantExample.js';
import { stripTones } from './pinyinTone.js';
import { segmentSentence } from '../utils/segmentSentence.js';
import { blankAnchorTokens } from '../utils/blankAnchor.js';
import { bankDistractors, isComponentOverlap } from '../utils/srs.js';
import { clashesWithAny } from './meaningFoils.js';
import { buildMeasureWordOptions, isGeAnswer, MW_GE_SESSION_SHARE } from './measureWordPick.js';

// Re-export for callers that historically imported blanking from this module.
export { blankAnchorTokens };

// Studyable corpus — HSK 1–3 only, must have a hanzi + an English gloss.
const VOCAB = vocabAll.filter(v => v.hsk >= 1 && v.hsk <= 3 && v.hanzi && v.english);

// ── Blueprints ───────────────────────────────────────────────────────────────
// Scaled-down but proportional to the real HSK exam. Section timers are sized to
// the real per-section split (listening the longest at HSK2/3), then trimmed to
// keep the whole sitting near the target wall-clock (~12 / ~25 / ~32 min).
export const EXAM_BLUEPRINTS = {
  1: {
    level: 1,
    minutes: 12,
    sections: [
      { key: 'listening', label: '听力', items: 15, seconds: 360 },
      { key: 'reading',   label: '阅读', items: 15, seconds: 360 },
    ],
  },
  2: {
    level: 2,
    minutes: 25,
    sections: [
      { key: 'listening', label: '听力', items: 20, seconds: 840 },
      { key: 'reading',   label: '阅读', items: 15, seconds: 660 },
    ],
  },
  3: {
    level: 3,
    minutes: 32,
    sections: [
      { key: 'listening', label: '听力', items: 20, seconds: 840 },
      { key: 'reading',   label: '阅读', items: 18, seconds: 720 },
      { key: 'writing',   label: '书写', items: 7,  seconds: 360 },
    ],
  },
};

// Overall pass mark (fraction of the scaled maximum). Compared integer-safely in
// scoreExam so an exact 60% still passes despite float rounding.
export const PASS_RATIO = 0.6;

// Difficulty spread across the level band, per level. A real HSK exam samples
// mostly from its own band plus a minority of lower-level words; these weights
// drive the weighted round-robin that interleaves the per-level candidate queues
// (HSK2 ≈ ⅓ HSK1 + ⅔ HSK2; HSK3 leans on its own band with a lower-level tail).
const DIFFICULTY_MIX = {
  1: { 1: 1 },
  2: { 1: 1 / 3, 2: 2 / 3 },
  3: { 1: 1 / 6, 2: 1 / 3, 3: 1 / 2 },
};

// Item types each section may serve, in attempt order. The LAST entry of each
// list is the section's UNIVERSAL type — one every eligible word can host — so a
// section always fills even when the spiced (gated) types run dry for a word.
const SECTION_TYPES = {
  listening: ['listen-choice', 'listen-meaning'],
  reading:   ['cloze', 'antonym', 'synonym', 'measure-word', 'meaning-mc'],
  writing:   ['sentence-builder', 'pick-character'],
};
const UNIVERSAL_TYPE = { listening: 'listen-meaning', reading: 'meaning-mc', writing: 'pick-character' };

// ── Seeded PRNG (mulberry32) ─────────────────────────────────────────────────
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Fisher–Yates using the seeded rng — returns a new array, never mutates input.
function shuffle(arr, rng) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const t = a[i]; a[i] = a[j]; a[j] = t;
  }
  return a;
}

// ── Small text helpers ───────────────────────────────────────────────────────
// The first gloss of a comma/paren-separated English field, for display.
const primaryGloss = en => {
  const raw = String(en || '').trim();
  if (!raw) return '';
  const wrapped = raw.match(/^\((.+)\)$/);
  if (wrapped) return wrapped[1].trim();
  const head = raw.split(/[,;]/)[0].trim();
  const stripped = head.replace(/\s*\([^)]*\)\s*$/, '').trim();
  return stripped || head;
};
// A normalised meaning key for de-duping foils (so no two options mean the same).
// Keyed on the SAME first segment primaryGloss displays (comma/semicolon/paren
// split, lower-cased) so two options can never render identical gloss text.
const normEn = en => primaryGloss(en).toLowerCase();
// Toneless letters-only pinyin, for sound-similarity comparison.
const tonelessKey = py => stripTones(py || '').replace(/[^a-zü]/g, '');
const charLen = hz => [...(hz || '')].length;

// Levenshtein between two short strings — ranks sound-alike foils.
function editDistance(a, b) {
  const m = a.length, n = b.length;
  if (!m) return n; if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      cur[j] = a[i - 1] === b[j - 1]
        ? prev[j - 1]
        : 1 + Math.min(prev[j - 1], prev[j], cur[j - 1]);
    }
    prev = cur;
  }
  return prev[n];
}

// ── Sentence eligibility (fully in-level) ────────────────────────────────────
// Max HSK across a sentence's constituent words, counting a multi-meaning
// surface form as its EASIEST meaning (mirrors analyzeSentence in
// segmentSentence.js). Returns null when the sentence contains an out-of-vocab
// token — such a sentence is never "fully in-level".
function sentenceMaxHsk(zh) {
  const tokens = segmentSentence(zh);
  if (tokens.some(t => t.type === 'unknown')) return null;
  let maxH = 0;
  for (const t of tokens) {
    if (t.type !== 'word') continue;
    let minH = Infinity;
    for (const id of (t.vocabIds || [])) {
      const v = VOCAB_BY_ID[id];
      if (v && v.hsk < minH) minH = v.hsk;
    }
    if (minH === Infinity) return null; // token maps to nothing resolvable
    if (minH > maxH) maxH = minH;
  }
  return maxH || null;
}

const sentenceInLevel = (zh, level) => {
  const h = sentenceMaxHsk(zh);
  return h != null && h <= level;
};

// Time/place adverbials whose position Chinese lets float, so a scrambled
// sentence containing them may have MORE than one grammatical order — unsafe for
// a single-canonical-answer word-ordering item. Conservative skip list (the pool
// is large; over-skipping costs nothing). Phase-2 curation can tighten/replace
// this via the exported predicate below.
const MOVABLE_ADVERBIALS = new Set([
  '今天', '明天', '昨天', '现在', '每天', '早上', '晚上', '中午', '下午', '上午',
  '今年', '明年', '去年', '这儿', '那儿', '这里', '那里', '有时候', '以前', '以后',
  '刚才', '平时', '一般',
]);

// Is this sentence a VETTED word-ordering candidate at `level`? Conservative:
// fully in-level, no internal punctuation (only a trailing mark), 4–6 word tiles
// (short + simple), and free of floating time/place adverbials that would admit a
// second grammatical order. Exported so phase-2 curation can supply a tighter,
// human-vetted predicate without touching the generator.
export function isVettedWordOrderSentence(zh, level) {
  if (!zh || !sentenceInLevel(zh, level)) return null;
  const tokens = segmentSentence(zh);
  if (tokens.some(t => t.type === 'unknown')) return null;
  const wordTokens = tokens.filter(t => t.type === 'word');
  if (wordTokens.length < 4 || wordTokens.length > 6) return null;
  // Punctuation must be trailing only — an internal comma makes "the" order ambiguous.
  const firstPunct = tokens.findIndex(t => t.type === 'punct');
  if (firstPunct !== -1 && tokens.slice(firstPunct).some(t => t.type === 'word')) return null;
  if (wordTokens.some(t => MOVABLE_ADVERBIALS.has(t.text))) return null;
  const trailing = tokens.filter(t => t.type === 'punct').map(t => t.text).join('');
  return { tiles: wordTokens.map(t => t.text), trailing };
}

// ── Foil builders ────────────────────────────────────────────────────────────
// A ranked list of foil vocab for `word`, distinct in BOTH hanzi and meaning
// from the word and from each other. Prefers the shipped semantic-distractor
// bank, then same-type (optionally same-length) words, then any word. Returns
// null if it can't reach `count` distinct foils (effectively never at HSK 1–3).
//
// `meaningFoils: true` — set it when the OPTIONS RENDER AS ENGLISH (buildPickMeaning).
// It drops candidates whose hanzi is nested with the prompt's (什么 / 干 against
// 干什么): a component's gloss is part of the compound's own meaning, so it is not
// a meaningfully wrong answer to "what does this word mean". Leave it OFF for the
// hanzi-option items (cloze, pick-character) — there, sharing characters with the
// answer is exactly what forces the learner to read the whole written word.
// It also applies the shared meaning-option clash rule (meaningFoils.js) to the
// DISPLAYED primary glosses, so no two options read as the same idea ("long
// time" / "long ago", "older brother" / "older sister", glad / happy).
function wordFoils(word, rng, count, { sameLen = false, exclude, avoidHanzi, avoidEn, meaningFoils = false } = {}) {
  const ex = exclude instanceof Set ? exclude : new Set(exclude || []);
  const len = charLen(word.hanzi);
  // Seed the "already used" sets with the prompt word AND anything the caller
  // needs foils to differ from by DISPLAY (e.g. a relation item's answer hanzi,
  // which isn't the prompt word) — otherwise a foil could render the same text.
  const usedHz = new Set([word.hanzi, ...(avoidHanzi || [])]);
  const usedEn = new Set([normEn(word.english), ...((avoidEn || []).map(normEn))]);
  const out = [];
  // Glosses already on the card, as displayed (meaningFoils only).
  const shownEn = meaningFoils ? [primaryGloss(word.english)] : null;
  const meaningClash = v => meaningFoils && clashesWithAny(shownEn, primaryGloss(v.english));
  const keep = v => {
    usedHz.add(v.hanzi); usedEn.add(normEn(v.english)); out.push(v);
    if (shownEn) shownEn.push(primaryGloss(v.english));
  };
  const consider = v => {
    if (!v || v.id === word.id || ex.has(v.id)) return;
    if (sameLen && charLen(v.hanzi) !== len) return;
    if (meaningFoils && isComponentOverlap(word.hanzi, v.hanzi)) return;
    if (usedHz.has(v.hanzi) || usedEn.has(normEn(v.english))) return;
    if (meaningClash(v)) return;
    keep(v);
  };
  // 1. Semantic-distractor bank (ranked) — the highest-quality foils.
  const bank = bankDistractors(word.id, {
    count: count + 4, exclude: new Set([word.id, ...ex]),
    resolve: id => VOCAB_BY_ID[id], rng,
    excludeComponentsOf: meaningFoils ? word.hanzi : null,
  });
  for (const v of bank) { if (out.length >= count) break; consider(v); }
  // 2. Same word type (parallel part of speech).
  if (out.length < count) {
    for (const v of shuffle(VOCAB.filter(v => v.type === word.type), rng)) {
      if (out.length >= count) break; consider(v);
    }
  }
  // 3. Any studyable word (still same-length if requested).
  if (out.length < count) {
    for (const v of shuffle(VOCAB, rng)) { if (out.length >= count) break; consider(v); }
  }
  // 4. Last resort: drop the same-length constraint so we always fill.
  if (out.length < count && sameLen) {
    const relaxed = { usedHz, usedEn };
    for (const v of shuffle(VOCAB, rng)) {
      if (out.length >= count) break;
      if (!v || v.id === word.id || ex.has(v.id)) continue;
      if (meaningFoils && isComponentOverlap(word.hanzi, v.hanzi)) continue;
      if (relaxed.usedHz.has(v.hanzi) || relaxed.usedEn.has(normEn(v.english))) continue;
      if (meaningClash(v)) continue;
      keep(v);
    }
  }
  return out.length >= count ? out.slice(0, count) : null;
}

// Sound-confusable words for the listening "which word" item: same syllable
// count, near-identical toneless pinyin differing SEGMENTALLY by 1–2 edits (never
// tone-only, which is unsolvable from one isolated word's audio). Distinct hanzi,
// distinct meaning, different audio. Closest first. Mirrors soundAlikeFoils in
// Study.jsx.
function soundAlikes(word) {
  const base = tonelessKey(word.pinyin);
  if (!base) return [];
  const len = charLen(word.hanzi);
  const fullPy = (word.pinyin || '').toLowerCase().replace(/\s+/g, '');
  const myMeaning = normEn(word.english);
  const seenHz = new Set([word.hanzi]);
  const scored = [];
  for (const v of VOCAB) {
    if (v.id === word.id || seenHz.has(v.hanzi)) continue;
    if (charLen(v.hanzi) !== len) continue;
    if ((v.pinyin || '').toLowerCase().replace(/\s+/g, '') === fullPy) continue; // same audio → unfair
    if (normEn(v.english) === myMeaning) continue; // a synonym could also be "right"
    const t = tonelessKey(v.pinyin);
    if (!t) continue;
    const d = editDistance(base, t);
    if (d >= 1 && d <= 2) { seenHz.add(v.hanzi); scored.push({ v, d }); }
  }
  scored.sort((a, b) => a.d - b.d);
  return scored.map(s => s.v);
}

// Assemble + shuffle a 4-option MC list from a correct option and its foils.
function mcOptions(correct, foils, rng) {
  return shuffle([{ ...correct, correct: true }, ...foils.map(f => ({ ...f, correct: false }))], rng);
}

// ── Item builders (each returns an item or null) ─────────────────────────────
// See-Chinese / hear-Chinese → pick the English meaning. Universal (every word).
function buildPickMeaning(word, section, type, rng) {
  // Options are English glosses → meaning-comprehension foils (no component overlap).
  const foils = wordFoils(word, rng, 3, { meaningFoils: true });
  if (!foils) return null;
  const options = mcOptions(
    { text: primaryGloss(word.english), wordId: word.id },
    foils.map(f => ({ text: primaryGloss(f.english), wordId: f.id })),
    rng,
  );
  return {
    section, type, wordId: word.id,
    prompt: { hanzi: word.hanzi, pinyin: word.pinyin, audio: word.hanzi },
    options,
  };
}

// Hear one word → pick the hanzi you heard from sound-alikes.
function buildListenChoice(word, rng) {
  const alikes = soundAlikes(word);
  if (alikes.length < 3) return null;
  const foils = alikes.slice(0, 3); // closest three
  const options = mcOptions(
    { text: word.hanzi, pinyin: word.pinyin, wordId: word.id },
    foils.map(f => ({ text: f.hanzi, pinyin: f.pinyin, wordId: f.id })),
    rng,
  );
  return {
    section: 'listening', type: 'listen-choice', wordId: word.id,
    prompt: { audio: word.hanzi, pinyin: word.pinyin, english: primaryGloss(word.english) },
    options,
  };
}

// Fill the blank in a fully-in-level sentence with the word (hanzi options). Walks
// the word's example sentences in order and takes the FIRST that is in-level AND
// blanks cleanly (see blankAnchorTokens) — skipping any where the answer would leak
// or the anchor only appears inside a compound. Deterministic (file order).
function buildCloze(word, level, rng) {
  const arr = sentences[word.id] || sentences[word.hanzi] || [];
  let sentence = null;
  let blanked = null;
  for (const s of arr) {
    if (!s || !s.zh || !s.zh.includes(word.hanzi)) continue;
    if (isWordOnlyExample(s.zh, word.hanzi)) continue;
    if (!sentenceInLevel(s.zh, level)) continue;
    const b = blankAnchorTokens(s.zh, word.hanzi);
    if (!b) continue;
    sentence = s; blanked = b; break;
  }
  if (!sentence) return null;
  const foils = wordFoils(word, rng, 3, { sameLen: true });
  if (!foils) return null;
  const options = mcOptions(
    { text: word.hanzi, wordId: word.id },
    foils.map(f => ({ text: f.hanzi, wordId: f.id })),
    rng,
  );
  return {
    section: 'reading', type: 'cloze', wordId: word.id,
    prompt: { sentence: blanked, pinyin: sentence.py, english: sentence.en, answerHanzi: word.hanzi },
    options,
  };
}

// Pick the opposite / near-twin. `map` decides which relation. The answer must
// itself be in-level; foils exclude every related word (so no foil is also right).
function buildRelated(word, type, level, rng) {
  const map = type === 'antonym' ? ANTONYM_MAP : SYNONYM_MAP;
  const rels = (map.get(word.id) || []).map(id => VOCAB_BY_ID[id])
    .filter(v => v && v.hsk <= level && v.hanzi !== word.hanzi);
  if (!rels.length) return null;
  const answer = rels[0];
  const foils = wordFoils(word, rng, 3, {
    exclude: new Set(rels.map(r => r.id)),
    avoidHanzi: [answer.hanzi], avoidEn: [answer.english],
  });
  if (!foils) return null;
  const options = mcOptions(
    { text: answer.hanzi, pinyin: answer.pinyin, english: primaryGloss(answer.english), wordId: answer.id },
    foils.map(f => ({ text: f.hanzi, pinyin: f.pinyin, english: primaryGloss(f.english), wordId: f.id })),
    rng,
  );
  return {
    section: 'reading', type, wordId: word.id,
    prompt: { hanzi: word.hanzi, pinyin: word.pinyin, english: primaryGloss(word.english) },
    options,
  };
}

// Pick the classifier a noun takes (classifier-hanzi options). Nouns only — the
// auto-generated NOUN_MW map carries a little non-noun noise (mirrors Study.jsx).
// Same rule as the study drill (measureWordPick.js): ask the SPECIFIC classifier
// when the noun also takes 个, with neighbour foils and exactly one correct
// option. Real HSK classifier items test specific classifiers, so a 个-only noun
// hosts this item only occasionally (MW_GE_SESSION_SHARE); otherwise the
// builder declines and the section moves on to another item type.
function buildMeasureWord(word, rng) {
  if (word.type !== 'noun') return null;
  const keys = NOUN_MW[word.id] || [];
  if (!keys.length) return null;
  if (isGeAnswer(keys) && rng() >= MW_GE_SESSION_SHARE) return null;
  const built = buildMeasureWordOptions(keys, { rng, alsoOk: NOUN_MW_ALSO_OK[word.id] });
  if (!built) return null;
  const options = built.map(o => ({ text: o.def.hz, correct: o.correct }));
  return {
    section: 'reading', type: 'measure-word', wordId: word.id,
    prompt: { hanzi: word.hanzi, pinyin: word.pinyin, english: primaryGloss(word.english) },
    options,
  };
}

// Meaning + pinyin → pick the right hanzi (hanzi options). Universal-ish; needs 3
// same-length distinct foils (always available at HSK 1–3).
function buildPickCharacter(word, rng) {
  const foils = wordFoils(word, rng, 3, { sameLen: true });
  if (!foils) return null;
  const options = mcOptions(
    { text: word.hanzi, wordId: word.id },
    foils.map(f => ({ text: f.hanzi, wordId: f.id })),
    rng,
  );
  return {
    section: 'writing', type: 'pick-character', wordId: word.id,
    prompt: { english: primaryGloss(word.english), pinyin: word.pinyin },
    options,
  };
}

// Arrange scrambled word tiles into the correct sentence. Vetted single-answer
// sentences only (see isVettedWordOrderSentence). The grader accepts the
// canonical order; the tiles are scrambled to a DIFFERENT order.
function buildSentenceBuilder(word, level, rng) {
  const arr = sentences[word.id] || sentences[word.hanzi] || [];
  for (const s of arr) {
    if (!s || !s.zh) continue;
    const vetted = isVettedWordOrderSentence(s.zh, level);
    if (!vetted) continue;
    const { tiles, trailing } = vetted;
    // Scramble to a distinct order (give up after a few tries → keep as-is only
    // if every attempt reproduces the canonical order, e.g. duplicate tiles).
    let scrambled = tiles;
    for (let i = 0; i < 6; i++) {
      const cand = shuffle(tiles, rng);
      if (cand.some((t, idx) => t !== tiles[idx])) { scrambled = cand; break; }
    }
    return {
      section: 'writing', type: 'sentence-builder', wordId: word.id,
      prompt: { english: s.en, pinyin: s.py, trailing },
      tiles: scrambled, answer: tiles,
    };
  }
  return null;
}

function tryBuild(type, word, level, rng) {
  switch (type) {
    case 'listen-meaning':   return buildPickMeaning(word, 'listening', 'listen-meaning', rng);
    case 'listen-choice':    return buildListenChoice(word, rng);
    case 'meaning-mc':       return buildPickMeaning(word, 'reading', 'meaning-mc', rng);
    case 'cloze':            return buildCloze(word, level, rng);
    case 'antonym':          return buildRelated(word, 'antonym', level, rng);
    case 'synonym':          return buildRelated(word, 'synonym', level, rng);
    case 'measure-word':     return buildMeasureWord(word, rng);
    case 'pick-character':   return buildPickCharacter(word, rng);
    case 'sentence-builder': return buildSentenceBuilder(word, level, rng);
    default:                 return null;
  }
}

// ── Candidate ordering (difficulty + topic spread) ───────────────────────────
// Spread words across topics: bucket by primary topic, shuffle buckets + members,
// then round-robin. Keeps any single topic from clustering.
function topicSpread(words, rng) {
  const buckets = new Map();
  for (const w of words) {
    const t = (w.topics && w.topics[0]) || 'misc';
    if (!buckets.has(t)) buckets.set(t, []);
    buckets.get(t).push(w);
  }
  const queues = shuffle([...buckets.keys()], rng).map(t => shuffle(buckets.get(t), rng));
  const out = [];
  let live = true;
  while (live) {
    live = false;
    for (const q of queues) if (q.length) { out.push(q.shift()); live = true; }
  }
  return out;
}

// Weighted round-robin (virtual-time / WFQ) interleave of the per-level queues:
// each queue advances at rate ∝ its weight, so the merged stream holds the
// target difficulty proportions as you walk it. Deterministic.
function difficultyInterleave(byLevel, weights) {
  const lanes = [];
  for (const [lvl, q] of byLevel) {
    const w = weights[lvl] || 0;
    if (w > 0 && q.length) lanes.push({ q, i: 0, key: 0, step: 1 / w });
  }
  const out = [];
  for (;;) {
    let best = null;
    for (const l of lanes) { if (l.i < l.q.length && (!best || l.key < best.key)) best = l; }
    if (!best) break;
    out.push(best.q[best.i++]);
    best.key += best.step;
  }
  return out;
}

// The ordered candidate anchor-word stream for an exam: in-level words, spread by
// topic within each HSK level, then interleaved across levels by difficulty mix.
function buildCandidates(level, rng) {
  const words = VOCAB.filter(v => v.hsk <= level);
  const byLevel = new Map();
  for (let l = 1; l <= level; l++) {
    const grp = topicSpread(words.filter(w => w.hsk === l), rng);
    if (grp.length) byLevel.set(l, grp);
  }
  return difficultyInterleave(byLevel, DIFFICULTY_MIX[level]);
}

// Fill one section: walk candidates (skipping anchors already used anywhere in
// the test), and for each try the section's item types in a rotating order so
// the mix spreads. Spiced types are capped at ~half the section; the universal
// type is uncapped so the section always reaches its target count.
function buildSection(sectionKey, needed, candidates, usedIds, level, rng) {
  const types = SECTION_TYPES[sectionKey];
  const universal = UNIVERSAL_TYPE[sectionKey];
  const maxPerType = Math.max(2, Math.ceil(needed * 0.5));
  const typeCounts = {};
  const items = [];
  let rot = 0;
  for (const word of candidates) {
    if (items.length >= needed) break;
    if (usedIds.has(word.id)) continue;
    let built = null;
    for (let k = 0; k < types.length; k++) {
      const type = types[(rot + k) % types.length];
      if (type !== universal && (typeCounts[type] || 0) >= maxPerType) continue;
      const item = tryBuild(type, word, level, rng);
      if (item) { built = item; break; }
    }
    if (!built) continue;
    built.id = `${sectionKey}-${items.length + 1}`;
    items.push(built);
    typeCounts[built.type] = (typeCounts[built.type] || 0) + 1;
    usedIds.add(word.id);
    rot++;
  }
  return items;
}

// ── Public: generate ─────────────────────────────────────────────────────────
// Deterministically build a full mock exam for `level` from `seed`. Omit `seed`
// (or pass a non-number) to mint a fresh random one — it's stored on the return
// and echoed into the result blob so any sitting can be reproduced.
export function generateExam(level, seed) {
  const bp = EXAM_BLUEPRINTS[level];
  if (!bp) throw new Error(`No exam blueprint for HSK ${level}`);
  const resolvedSeed = (typeof seed === 'number' && Number.isFinite(seed))
    ? (seed >>> 0)
    : (Math.floor(Math.random() * 2 ** 32) >>> 0);
  const rng = mulberry32(resolvedSeed);
  const candidates = buildCandidates(level, rng);
  const usedIds = new Set();
  const sections = {};
  for (const sec of bp.sections) {
    sections[sec.key] = {
      key: sec.key,
      label: sec.label,
      seconds: sec.seconds,
      items: buildSection(sec.key, sec.items, candidates, usedIds, level, rng),
    };
  }
  return { level, seed: resolvedSeed, minutes: bp.minutes, sections };
}

// Flat list of every item across sections, in section order — convenience for
// the caller (progress counters, etc.).
export function allItems(exam) {
  const out = [];
  for (const key of Object.keys(exam.sections)) out.push(...exam.sections[key].items);
  return out;
}

// ── Public: grade + score ────────────────────────────────────────────────────
// Grade one item against a learner response.
//   - MC items: response is the chosen option's index into item.options.
//   - sentence-builder: response is the placed tile array (compared to item.answer).
// Anything malformed / unanswered grades as incorrect.
export function gradeItem(item, response) {
  if (!item) return false;
  if (item.type === 'sentence-builder') {
    return Array.isArray(response) && Array.isArray(item.answer)
      && response.length === item.answer.length
      && response.every((t, i) => t === item.answer[i]);
  }
  const opts = item.options || [];
  const idx = (response && typeof response === 'object') ? opts.indexOf(response) : response;
  return !!opts[idx]?.correct;
}

// Score a completed exam into the result blob. `responses` maps item.id → the
// learner's response (see gradeItem). The caller supplies dateISO + durationSec
// (the engine doesn't observe the clock). Section scaled = round(raw/items*100);
// scaledMax = 100 per section; pass ≥ 60% overall (compared integer-safely).
export function scoreExam(exam, responses = {}, { dateISO = new Date().toISOString(), durationSec = 0 } = {}) {
  const sections = {};
  let scaledTotal = 0;
  let scaledMax = 0;
  for (const key of Object.keys(exam.sections)) {
    const secItems = exam.sections[key].items;
    const items = secItems.length;
    let raw = 0;
    for (const it of secItems) if (gradeItem(it, responses[it.id])) raw++;
    const scaled = items ? Math.round((raw / items) * 100) : 0;
    sections[key] = { raw, items, scaled };
    scaledTotal += scaled;
    scaledMax += 100;
  }
  // Integer-safe ≥60%: scaledTotal/scaledMax ≥ 3/5  ⇔  scaledTotal*5 ≥ scaledMax*3.
  const passed = scaledMax > 0 && scaledTotal * 5 >= scaledMax * 3;
  return {
    level: exam.level,
    dateISO,
    seed: exam.seed,
    sections,
    scaledTotal,
    scaledMax,
    passed,
    durationSec,
  };
}

// Human-facing verdict for a result blob — the pass/fail line + the always-on
// disclaimer caption.
export function verdict(result) {
  return {
    passed: result.passed,
    line: result.passed
      ? `You'd likely pass HSK ${result.level}.`
      : 'Not quite — keep training.',
    caption: 'Practice estimate, not an official score.',
  };
}
