import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import vocabAll from '../hsk-vocabulary.json';
const vocab = vocabAll.filter(v => v.hsk >= 1 && v.hsk <= 3);
import sentences from '../example-sentences.json';
import { rateWord, markSeen } from './data.js';
import { speak, speakSentence, speakPhoneticsFoil, hasPhoneticsFoil } from './audio.js';
import { SKILLS } from './data.js';
import { makeMultiTonePair, makeMultiTonePairSeeded, stripTones, splitPinyinSyllables, parseSyllable } from './pinyinTone.js';
import { elementStatus, recordSuggestion } from './phoneticsLedger.js';
import { SOUND_SETS as PHONETIC_SOUND_SETS, SYLLABLES as PHONETIC_SYLLABLES } from '../constants/toneDrills.js';
import { weakIds, forgottenIds, getSessionLength, drillSkillPrefs, getItemsStudied, getDailyGoal, isStudied } from './data.js';
import { getDrill, getDrillByMode, liveModesForSkill, DRILLS, isDrillUnlocked } from './drills.js';
import { isDrillNew, markDrillPractised } from './notifications.js';
import { allowedHskLevels } from './plan.js';
import DrillHeading from './DrillHeading.jsx';
import WordMeta from './WordMeta.jsx';
import { useViewport } from './useViewport.js';
import { isAudioAdmin, isFlagged, toggleFlag, flagList } from './audioFlags.js';
import { getDailyTier, FIRST_TIER } from './dailyTiers.js';
import TierEmblem from './TierEmblem.jsx';
import { getDailyWordProgress } from '../utils/streak.js';
import { pickComprehensibleSentence, buildStudiedIdSet, bankDistractors } from '../utils/srs.js';
import { preloadSentenceVocab } from '../utils/sentenceVocab.js';

// Kick off the comprehensible-input index load when the study module mounts so
// the reading / listen-sentence pickers below have a live sync index by the time
// the learner reaches those cards. Fire-and-forget: until it resolves the
// pickers fall back to today's first-sentence choice (never starve a card).
preloadSentenceVocab().catch(() => {});

// The reading-skill drills whose antonym/synonym variants Smart Mix folds in —
// each must be unlocked before it can surface, so a beginner's Smart Mix sticks
// to plain reading until they've earned the variants.
const VARIANT_DRILL_BY_MODE = {
  antonym: DRILLS.find(d => d.mode === 'antonym'),
  synonym: DRILLS.find(d => d.mode === 'synonym'),
};
// The generative meaning→Chinese variant Smart Mix folds into recall reps once
// earned — the active-recall direction (see RecallProduceCard). Gated so a
// brand-new learner builds recognition first, then starts producing.
const RECALL_PRODUCE_DRILL = DRILLS.find(d => d.mode === 'recall-produce');
// The sentence-listening variant Smart Mix folds into listening reps once earned
// — hear a whole sentence (connected speech) instead of an isolated word. Gated,
// and only for words that have an example sentence to play.
const LISTEN_SENTENCE_DRILL = DRILLS.find(d => d.mode === 'listen-sentence');
// The listening-discrimination variant ("which word did you hear") Smart Mix
// folds into listening reps once earned — pick the heard word from sound-alike
// foils. Gated, and only for words that have ≥2 confusable foils to offer.
const LISTEN_CHOICE_DRILL = DRILLS.find(d => d.mode === 'listen-choice');
// The dictation variant Smart Mix folds into listening reps once earned — hear
// the word (no text) and spell it out from character tiles. Gated to multi-
// character words (a single char would just be "pick the character").
const DICTATION_DRILL = DRILLS.find(d => d.mode === 'dictation');
// The Stroke Order (writing) drill Smart Mix folds into the recall fallback slot
// once earned — trace the character by hand. It renders for any word with a
// hanzi, but drillSkillPrefs only surfaces a skill whose track has already been
// started (repetitions > 0), so without this a writing card would be trapped on
// the 2-3 chars that happen to have a started writing track instead of spreading
// across every studied word. Folding it into the always-available recall slot
// (probability-gated) lets it rotate in naturally, like the other variants.
const WRITING_DRILL = DRILLS.find(d => d.mode === 'writing');
import { ANTONYM_MAP, SYNONYM_MAP, VOCAB_BY_ID, FAMILY_MAP, HANZI_TO_IDS } from '../constants/vocabData.js';
import WORD_BREAKDOWN from '../constants/wordBreakdown.js';
import { MW_DEFS, NOUN_MW } from '../constants/measureWords.js';
import { COLLOCATION_PAIRS } from '../constants/collocations.js';
import RADICAL_DEFS, { getRadicalsForChar } from '../constants/radicals.js';
import { getConfusablesForWord, CONFUSABLE_MAP } from '../constants/confusables.js';
import CONFUSABLE_TIPS from '../constants/confusable-tips.json';
import { loadGame } from '../utils/saveLoad.js';
import PARTICLE_GRAMMAR from '../constants/particleGrammar.js';
import PREPOSITION_GRAMMAR from '../constants/prepositionGrammar.js';
import WritingCard from './WritingCard.jsx';
import ProductionCard from './ProductionCard.jsx';
import { REGISTER_PAIRS } from '../constants/registerPairs.js';
import { segmentSentence } from '../utils/segmentSentence.js';
import { generateNumberTimeItem, NUMBER_TIME_CATEGORY, NUMBER_TIME_DIGITS } from '../utils/numberDictation.js';
import { STARTER_WORD_IDS } from '../constants/starterWords.js';

// ── Phonetics diagnosis (Tone Gym reinforcement bridge) ──────────────────────
// Precompute, per Tone Gym contrast set, which initials and finals it involves
// (parsed from its option syllables) — mirrors the phonetics ledger's own
// soundMapModel involvement logic, but for BOTH the initial and final so a missed
// word can be traced to any contrast that trains one of its sounds.
const PHONETIC_SET_INVOLVEMENT = (Array.isArray(PHONETIC_SOUND_SETS) ? PHONETIC_SOUND_SETS : []).map(set => {
  const initials = new Set();
  const finals = new Set();
  for (const id of set.options || []) {
    const syl = PHONETIC_SYLLABLES[id];
    if (!syl) continue;
    const p = parseSyllable(syl.pinyin || syl.base || '');
    if (p.initial) initials.add(p.initial);
    if (p.final) finals.add(p.final);
  }
  return { id: set.id, initials, finals };
});

// Diagnose a word the learner just missed (in listening/phonetics) down to its
// phonetic elements: split its pinyin, parse each syllable, gather the ledger
// elements it exercises (tone:N for each tone; every c:<setId> whose contrast
// involves one of its initials/finals), and record a reinforce SUGGESTION for any
// element the ledger currently rates 'weak'. Pure ledger write — no SRS change, no
// UI. Returns the element keys it recorded (for testing). Exported so it can be
// unit-tested directly rather than through a full card render.
export function diagnoseWordComponents(word) {
  if (!word || !word.pinyin) return [];
  let syls;
  try { syls = splitPinyinSyllables(word.pinyin); } catch { return []; }
  const related = new Set();
  for (const syl of syls) {
    const { initial, final, tone } = parseSyllable(syl);
    if (tone >= 1 && tone <= 4) related.add(`tone:${tone}`);
    for (const inv of PHONETIC_SET_INVOLVEMENT) {
      if ((initial && inv.initials.has(initial)) || (final && inv.finals.has(final))) related.add(`c:${inv.id}`);
    }
  }
  const recorded = [];
  for (const key of related) {
    if (elementStatus(key) === 'weak') { recordSuggestion(key, word.id); recorded.push(key); }
  }
  return recorded;
}

// Words this word has a resolvable opposite for — gates the antonym drill.
function antonymsFor(word) {
  return (ANTONYM_MAP.get(word.id) || []).map(id => VOCAB_BY_ID[id]).filter(Boolean);
}

// The single character the char-meaning drill quizzes, and its gloss. A
// single-character word IS its own character (meaning = the word's primary
// gloss); a multi-character word uses its first curated component (from
// WORD_BREAKDOWN). Null when neither applies — that gates the drill.
function charMeaningTarget(word) {
  const h = word.hanzi || '';
  if (h.length === 1) {
    return { char: h, meaning: (word.english || '').split(/[,;(]/)[0].trim(), parts: null };
  }
  const parts = WORD_BREAKDOWN[h];
  if (parts && parts.length) return { char: parts[0].char, meaning: parts[0].meaning, parts };
  return null;
}

// Grammar explanation for a word that's a particle or preposition (function,
// pattern, tip, examples). Gates the grammar drill.
function grammarInfoFor(word) {
  return PARTICLE_GRAMMAR[word.hanzi] || PREPOSITION_GRAMMAR[word.hanzi] || null;
}

// The component breakdown of a multi-char word, but only when its parts are all
// single characters that concatenate back to the word exactly — so the assembled
// tiles can reconstruct it. Gates the build-word drill.
function buildWordParts(word) {
  const parts = WORD_BREAKDOWN[word.hanzi];
  if (!parts || parts.length < 2) return null;
  const chars = parts.map(p => p.char);
  if (chars.some(c => [...c].length !== 1) || chars.join('') !== word.hanzi) return null;
  return parts; // [{ char, meaning }]
}

// The example sentence the cloze drill blanks — the first one that actually
// contains the word's hanzi (so there's something to blank out). Null gates it.
function clozeSample(word) {
  const arr = sentences[word.id] || sentences[word.hanzi] || [];
  return arr.find(s => s.zh && s.zh.includes(word.hanzi)) || null;
}

// The example sentence the sentence-listening drill plays — the first one the
// word has, preferring one that contains the word so the target is actually
// heard in the audio. Null gates the drill.
function listeningSentence(word) {
  const arr = sentences[word.id] || sentences[word.hanzi] || [];
  if (!arr.length) return null;
  return arr.find(s => s.zh && s.zh.includes(word.hanzi)) || arr[0];
}

// Gates whether the current card shows the "E play sentence" hint: returns a
// representative example for the mode, else null. It only decides HINT
// VISIBILITY — the E key itself plays whatever sentence the card registered via
// useCardAudio. For most modes that's the same sentence; for reading /
// listen-sentence the card may display a comprehensibility-picked sentence that
// differs from this arr[0], so treat the return value as "does an example exist
// for this mode," not "the exact sentence E will play." Null when the card shows
// no example (E is a no-op there). ONLY the modes whose cards register a sentence
// return one here; every MC / writing / character card that shows no sentence
// falls through to null so the E hint stays hidden.
// number-time's utterance is GENERATED in-card (not drawn from the sentence
// store), so there's no stored sample to hand back — but the card DOES register
// replayable sentence audio, and the E/R keys + their chips only light when
// cardExampleSentence is truthy (they AND on it). This marker is that truthiness
// signal: a stable object with NO `.zh`, so the store-fallback branches
// (`else if (sample.zh) …`) stay inert and the actual playback always routes
// through the card's registered audio.sentence / audio.slow. AdminAudioFlag reads
// the sentence store directly (not this helper), so it's unaffected.
const NUMBER_TIME_AUDIO_MARKER = { generated: true };
function cardExampleSentence(word, mode, isIntro) {
  if (!word) return null;
  if (isIntro) return sentences[word.id]?.[0] || sentences[word.hanzi]?.[0] || null;
  switch (mode) {
    case 'cloze':
    case 'context':
      return clozeSample(word);
    case 'number-time':
      return NUMBER_TIME_AUDIO_MARKER;
    case 'grammar':
      return grammarInfoFor(word)?.examples?.[0] || null;
    case 'recall':
    case 'recall-produce':
    case 'listening':
    case 'listen-sentence':
    case 'reading':
      return sentences[word.id]?.[0] || sentences[word.hanzi]?.[0] || null;
    default:
      return null; // char-meaning and all MC/writing/production cards: no example
  }
}

// Toneless base pinyin (letters only) for sound-similarity comparison.
function tonelessPinyin(py) {
  return stripTones(py).replace(/[^a-zü]/g, '');
}

// Edit distance between two short strings — used to rank sound-alike foils.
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

// Sound-confusable words for the listening-discrimination drill: same syllable
// count, near-identical toneless pinyin that differs SEGMENTALLY — a 1–2 edit
// difference in consonants/vowels (n/l, s/sh, -n/-ng, a single-segment swap),
// never a tone-only difference. The toneless base must actually differ
// (d >= 1): a tone-only foil (e.g. 马 mǎ vs 吗 ma, 门 mén vs 们 men) is
// unsolvable here — the drill plays one isolated word with no reference to judge
// tone against, so the audio has to uniquely identify the answer by its
// segments. Also excludes self, identical audio (same full pinyin) and same-
// meaning synonyms. Closest first. Gates the drill.
export function soundAlikeFoils(word) {
  const base = tonelessPinyin(word.pinyin);
  if (!base) return [];
  const len = [...word.hanzi].length;
  const fullPy = (word.pinyin || '').toLowerCase().replace(/\s+/g, '');
  const norm = s => (s || '').toLowerCase().split(/[,;(]/)[0].trim();
  const myMeaning = norm(word.english);
  const scored = [];
  for (const v of vocab) {
    if (v.id === word.id) continue;
    if ([...v.hanzi].length !== len) continue;
    if ((v.pinyin || '').toLowerCase().replace(/\s+/g, '') === fullPy) continue; // identical audio → unfair
    if (norm(v.english) === myMeaning) continue; // a synonym could also be "correct"
    const t = tonelessPinyin(v.pinyin);
    if (!t) continue;
    const d = editDistance(base, t);
    // d >= 1 drops tone-only twins (identical toneless base) — unsolvable for
    // isolated word audio; require an audible segmental difference of 1–2 edits.
    if (d >= 1 && d <= 2) scored.push({ word: v, d });
  }
  scored.sort((a, b) => a.d - b.d);
  return scored.map(s => s.word);
}

// The word split into individual characters for the audio-only dictation drill.
// Only multi-character words — a single char would collapse to "pick the
// character". Null gates the drill.
function dictationChars(word) {
  const chars = [...(word.hanzi || '')];
  return chars.length >= 2 ? chars : null;
}

// Measure-word keys assigned to a noun (first = most common), or [] — gates the
// measure-word drill, which only makes sense for nouns that take a classifier.
function measureWordKeys(word) {
  return NOUN_MW[word.id] || [];
}

// Curated collocation pairs where this word is the word that BELONGS in the
// blank (vs a plausible near-synonym foil). Gates the collocation drill.
function collocationPairsFor(word) {
  return COLLOCATION_PAIRS.filter(p => p.correctHanzi === word.hanzi);
}

// Three meaning-distinct distractor words for a pick-the-character MC, preferring
// the same type and character length so the options read as parallel choices.
// Null if we somehow can't find three (effectively never). Pure-ish: the seed is
// the word, so it's stable per word across a session via useMemo.
function pickCharDistractors(word) {
  const norm = s => (s || '').toLowerCase().split(/[,;(]/)[0].trim();
  const len = [...word.hanzi].length;
  const usedEn = new Set([norm(word.english)]);
  const out = [];
  const tiers = [
    vocab.filter(v => v.id !== word.id && v.type === word.type && [...v.hanzi].length === len),
    vocab.filter(v => v.id !== word.id && [...v.hanzi].length === len),
    vocab.filter(v => v.id !== word.id),
  ];
  for (const pool of tiers) {
    for (const v of [...pool].sort(() => Math.random() - 0.5)) {
      const k = norm(v.english);
      if (usedEn.has(k)) continue;
      usedEn.add(k); out.push(v);
      if (out.length >= 3) return out;
    }
  }
  return out.length >= 3 ? out : null;
}

// A confusable (look-alike) foil for a single-character word, with its pinyin/
// meaning where known. Gates the look-alikes drill (single chars only, so the
// two options compare like-for-like).
function confusableFoilFor(word) {
  if ([...(word.hanzi || '')].length !== 1) return null;
  const info = getConfusablesForWord(word.hanzi, VOCAB_BY_ID);
  const entry = info.find(e => e.char === word.hanzi && e.confusables.length);
  if (!entry) return null;
  const withPy = entry.confusables.filter(c => c.pinyin);
  return (withPy.length ? withPy : entry.confusables)[0]; // { char, pinyin, english, id }
}

// Personal-confusion foils the learner has actually logged for this word (and the
// reverse direction — if A was confused for B, B is just as much a trap). Reads
// the same `confusedWith: { [otherVocabId]: count }` data the Library "Mixed-up"
// filter and rateWord use, sourced from the persisted save. Returns vocab ids
// ordered by miss-count (highest first). Empty when there's no logged confusion.
// Cheap localStorage read; callers run it once per word inside a useMemo([word.id]).
function loggedConfusedIdsFor(word) {
  let srsMap = null;
  try { srsMap = loadGame()?.srsMap || null; } catch { srsMap = null; }
  if (!srsMap) return [];
  const counts = new Map();
  const bump = (id, n) => { if (id && id !== word.id && n > 0) counts.set(id, (counts.get(id) || 0) + n); };
  // Forward: this word's own confusedWith map.
  const own = srsMap[word.id]?.confusedWith;
  if (own) for (const [otherId, n] of Object.entries(own)) bump(otherId, n);
  // Reverse: any other word that logged confusion *with* this word.
  for (const [id, entry] of Object.entries(srsMap)) {
    if (id === word.id) continue;
    const n = entry?.confusedWith?.[word.id];
    if (n > 0) bump(id, n);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id);
}

// Pick ONE confusable distractor for a multiple-choice question, so every MC drill
// doubles as passive look-alike training — without turning the whole question into
// a look-alike test (the cap is enforced by callers requesting a single foil).
// Priority: (a) the learner's own logged confusedWith foils for this word, then
// (b) curated look-alike characters from CONFUSABLE_MAP. Returns the chosen vocab
// entry, or null when no eligible confusable exists (caller keeps its random
// fallback). `exclude` is the set of ids already used (the correct answer(s), the
// word itself, and any answer-equivalents) — never returns one of those.
//
// Word-level drills only: options must be real, selectable vocab, so a foil that's
// a sub-character component (id:null in the confusable map) is skipped here. For
// char-level glyph drills (the Look-alikes drill), use confusableFoilFor instead —
// this helper is not stacked on top of that drill.
function confusableVocabDistractor(word, exclude) {
  const ex = exclude instanceof Set ? exclude : new Set(exclude || []);
  const usedHanzi = new Set();
  for (const id of ex) { const v = VOCAB_BY_ID[id]; if (v) usedHanzi.add(v.hanzi); }
  usedHanzi.add(word.hanzi);

  // (a) Learner's logged personal confusions — must resolve to real vocab that
  // isn't excluded and isn't written identically to the prompt/answer.
  for (const id of loggedConfusedIdsFor(word)) {
    if (ex.has(id)) continue;
    const v = VOCAB_BY_ID[id];
    if (v && !usedHanzi.has(v.hanzi)) return v;
  }

  // (b) Curated look-alike characters for any character of the word. getConfusables
  // gives back each foil's matched vocab id (null for sub-character components,
  // which can't be a word option) — keep only those with a real id.
  const info = getConfusablesForWord(word.hanzi, VOCAB_BY_ID);
  const ranked = [];
  for (const e of info) {
    for (const cf of e.confusables) {
      if (!cf.id) continue;              // sub-character component → not a word option
      if (ex.has(cf.id)) continue;       // never the correct answer / already used
      const v = VOCAB_BY_ID[cf.id];
      if (!v || usedHanzi.has(v.hanzi)) continue;
      ranked.push(v);
    }
  }
  if (!ranked.length) return null;
  // Pick deterministically-randomly so order is stable inside the caller's
  // useMemo (the caller seeds randomness off word.id via its own shuffle).
  return ranked[Math.floor(Math.random() * ranked.length)];
}

// The first character of this word that maps to a known radical, with that
// radical's definition. Gates the radical-recall drill.
function radicalForWord(word) {
  for (const ch of (word.hanzi || '')) {
    const keys = getRadicalsForChar(ch);
    if (keys.length && RADICAL_DEFS[keys[0]]) return { char: ch, def: RADICAL_DEFS[keys[0]] };
  }
  return null;
}

// A curated lexical family this word belongs to, with ≥3 resolvable members —
// enough to show 3 family members + 1 intruder. Gates the word-family drill.
function wordFamilyFor(word) {
  for (const f of (FAMILY_MAP.get(word.id) || [])) {
    const members = f.members.map(id => VOCAB_BY_ID[id]).filter(Boolean);
    if (members.length >= 3) return { family: f, members };
  }
  return null;
}

// Variant forms with the same meaning (the "also written as" pairs) — gates the
// synonym drill.
function synonymsFor(word) {
  return (SYNONYM_MAP.get(word.id) || []).map(id => VOCAB_BY_ID[id]).filter(Boolean);
}

// ── Numbers & time (number-time) ─────────────────────────────────────────────
// Anchor words that drive the number/time dictation drill, each with the OTHER
// words it needs studied before its rich category (time/date/price/weekday) can
// be generated. The category comes from numberDictation.js; the prereqs are
// layered on here (Study owns gating). The core digits gate every category — a
// number can't be read without them — and the richer categories add their own
// words (点 for time, 月+号 for a date, 块 for a price, 星期 for a weekday).
const NUMBER_TIME_PREREQ = {
  number: [],
  time: ['点_oclock'],
  date: ['月', '号_date'],
  price: ['块_mw'],
  weekday: ['星期'],
  year: ['年'],
  temperature: ['度_degree'],
  age: ['岁'],
};
const NUMBER_TIME_ANCHORS = new Map(
  Object.entries(NUMBER_TIME_CATEGORY).map(([id, category]) => [
    id,
    { category, prereqIds: [...NUMBER_TIME_PREREQ[category], ...NUMBER_TIME_DIGITS] },
  ]),
);
function isNumberTimeAnchor(word) {
  return NUMBER_TIME_ANCHORS.has(word.id);
}
// Are all of the anchor's prerequisite words (digits + its category words) among
// the learner's studied set? Gates the drill so a number is never dictated before
// the learner can read its digits, nor a date before 月/号 are known.
function numberTimePrereqsStudied(word, studiedSet) {
  const a = NUMBER_TIME_ANCHORS.get(word.id);
  if (!a || !studiedSet) return false;
  return a.prereqIds.every(id => studiedSet.has(id));
}

// ── Sentence builder (sentence-builder) ──────────────────────────────────────
// The word-order drill: a comprehensible sentence whose tokens segment into 3–8
// word tiles, with punctuation only at the end (an internal comma would make the
// "correct order" ambiguous). Punctuation is NEVER a tile — it's appended
// statically after the assembled words. Returns the chosen sentence, its ordered
// word tiles, and the trailing punctuation; null gates the drill.
function sentenceBuilderSample(word, studiedIds = null) {
  const byId = sentences[word.id];
  const entries = byId || sentences[word.hanzi] || [];
  const headword = byId ? word.id : word.hanzi;
  const sample = pickComprehensibleSentence(entries, { headword, targetHanzi: word.hanzi, studiedIds, preferContains: true });
  if (!sample?.zh) return null;
  const tokens = segmentSentence(sample.zh);
  // Every non-punct token must be a real vocab word (no out-of-vocab tiles).
  if (tokens.some(t => t.type === 'unknown')) return null;
  const wordTokens = tokens.filter(t => t.type === 'word');
  if (wordTokens.length < 3 || wordTokens.length > 8) return null;
  // Punctuation must be trailing only — no word token may follow the first punct.
  const firstPunct = tokens.findIndex(t => t.type === 'punct');
  if (firstPunct !== -1 && tokens.slice(firstPunct).some(t => t.type === 'word')) return null;
  const trailing = tokens.filter(t => t.type === 'punct').map(t => t.text).join('');
  return { sample, tiles: wordTokens.map(t => t.text), trailing };
}

// Grade a placed tile order against the correct order. Returns overall
// correctness plus a per-position "misplaced" mask (for tinting the reveal). Word
// order can be flexible, so a miss is framed as "one correct order", not "wrong".
// Exported for unit testing.
export function gradeSentenceBuilder(placedTiles, correctTiles) {
  const correct = placedTiles.length === correctTiles.length
    && placedTiles.every((t, i) => t === correctTiles[i]);
  const misplaced = correctTiles.map((t, i) => placedTiles[i] !== t);
  return { correct, misplaced };
}

// ── Sentence shadow (sentence-shadow) ────────────────────────────────────────
// Hear a whole sentence, repeat it aloud, self-rate speaking. Gated exactly like
// sentence-listening: a comprehensible sentence must exist for the word.
function sentenceShadowSample(word, studiedIds = null) {
  const byId = sentences[word.id];
  const entries = byId || sentences[word.hanzi] || [];
  if (!entries.length) return null;
  const headword = byId ? word.id : word.hanzi;
  return pickComprehensibleSentence(entries, { headword, targetHanzi: word.hanzi, studiedIds, preferContains: true });
}

// ── Register (register) ──────────────────────────────────────────────────────
// Curated "which near-synonym fits this situation?" items attached to this word
// as their anchor headword. Gates the register drill.
function registerItemsFor(word) {
  return REGISTER_PAIRS.filter(p => p.anchorHanzi === word.hanzi);
}

// Pool selection mirrors the real app's Smart Mix at minimal scale.
// Priority is overdue cards, then any due, then fresh-but-studied, then new.
// Focusing (optional, mutually exclusive) narrows the card modes:
//   `focusDrill` — a drill id; forces every card to that one drill's mode.
//   `focusSkill` — a skill key; blends the live drills tagged to that skill
//                  (e.g. Reading mixes 'reading' and 'antonym'), so "Mixed
//                  Reading" still trains the whole skill, not just one drill.
// Either way, words where none of the focus modes can render are dropped.
// `weakOnly` (optional) restricts the pool to struggling words (isStruggling).
// `refreshOnly` (optional) restricts it to forgotten words (isWordForgotten) —
// the "To refresh" set, so the count Home shows and this session's pool agree.
// `singleWordId` (optional) builds a short multi-skill mini-drill on one word.
// Exported for unit testing (see Study.refresh-pool.test.jsx). The refreshOnly
// branch is the regression surface: a forgotten word has every track lapsed to
// reps 0, which the due/fresh blend structurally excludes.

// --- Smart Mix variety knobs (studied-due selection & writing pacing) ---
// A word graded within this window is DEMOTED (not excluded) in the studied-due
// ranking so back-to-back sessions don't re-serve what the learner just saw. SRS
// debt overrides it (see OVERDUE_MARGIN_MS): freshness never starves a real review.
const RECENT_SEEN_COOLDOWN_MS = 6 * 60 * 60 * 1000; // 6 hours
// A word overdue by MORE than this margin is "genuinely overdue" — real SRS debt.
// Such words ignore the recently-seen cooldown and are force-included in the sample,
// so overdue reviews virtually always surface even if the learner touched them today.
const OVERDUE_MARGIN_MS = 12 * 60 * 60 * 1000; // 12 hours
// Widen the studied-due candidate window to this multiple of the per-session target,
// then sample the target from it biased toward most-overdue. Mirrors the writing
// bonus-batch window (srs.js) and the refreshOnly shuffle: a larger draw pool means
// consecutive sessions rotate through different due words instead of the same top-N.
const STUDIED_WINDOW_FACTOR = 1.75;
// At most this many writing cards per session, deduplicated by HANZI (never twice for
// the same character string — two meaning-entries of 好 would re-trace identical strokes).
const WRITING_PER_SESSION_CAP = 2;
// Odds a hanzi-bearing word with an unstarted writing track earns its first writing rep
// (lowered from 0.25 so writing spreads across more distinct characters; the cap bounds it).
const WRITING_PROMOTE_P = 0.15;

// --- Phonetics blend (Layer 2) knobs ---
// Word-anchored tone-pair practice folded LIGHTLY into Smart Mix. At most this many
// phonetics cards land per session via the blend: it caps the injected card (a plain,
// non-due studied card converted into one tone-pair card) and — for a newcomer only —
// also clamps naturally-due phonetics, so a run of due phonetics tracks can't flood a
// gentle session. A veteran's due phonetics reviews stay UNCAPPED (never demoted); a
// natural phonetics card simply consumes the cap and thereby pre-empts the injection.
const PHONETICS_PER_SESSION_CAP = 1;
// The blend stays OFF until the learner has this many distinct studied words, so brand-new
// accounts see no phonetics at all (gates both the newcomer pass-through and the injection).
const PHONETICS_MIN_STUDIED = 5;
// Odds a plain, non-due studied card is converted into the session's one phonetics card.
// Chosen so a newcomer with no phonetics reps still reliably meets tone pairs (the cap,
// not this probability, is what keeps it to a single card).
const PHONETICS_INJECT_P = 0.4;

// --- Newcomer "slow lift-off" knobs (default Smart Mix only) ---
// Until the learner has this many distinct STUDIED items, the default Smart Mix runs a
// gentler flavour: curated fresh ordering, a hard cap on brand-new words per session,
// and only the three easiest skills (recall/reading/listening). At/above this threshold
// behaviour is byte-identical to the legacy path. Chosen ≤ 15 so it never trips the
// existing suites (which study 20–30 words) and stays within the first ~HSK-1 sitting.
const NEWCOMER_ITEMS_STUDIED_MAX = 15;
// Below this, the tightest new-word cap; between it and the max, the looser cap.
const NEWCOMER_RAMP_STEP = 6;
const NEWCOMER_FRESH_CAP_EARLY = 3; // itemsStudied < 6 → at most 3 brand-new words
const NEWCOMER_FRESH_CAP_MID = 5;   // 6 ≤ itemsStudied < 15 → at most 5 brand-new words
// A newcomer session is never shorter than this (a truly-zero account still gets a
// real first sitting even though its new-word cap is only 3). Studied/introduced words
// fill first; fresh words are allowed past the cap only to reach this floor.
const NEWCOMER_MIN_SESSION = 6;
// The skills a newcomer's default Smart Mix may assign. The core three are always
// allowed; phonetics is allowed too but only once the learner has a small footing
// (itemsStudied ≥ PHONETICS_MIN_STUDIED, enforced in the gate below) and is held to a
// hard per-session cap — see the phonetics blend (Layer 2). Still NO writing / production
// / recall-produce / sentence or discrimination promotions until past the max.
const NEWCOMER_MODES = new Set(['recall', 'reading', 'listening', 'phonetics']);
// Rank a fresh word by its position in the curated starter list (lower = met earlier);
// non-starter words rank last (Infinity) and keep their random order behind the starters.
const STARTER_RANK = new Map(STARTER_WORD_IDS.map((id, i) => [id, i]));
const starterRankOf = (w) => (STARTER_RANK.has(w.id) ? STARTER_RANK.get(w.id) : Infinity);

// Weighted shuffle (Efraimidis–Spirakis): higher weight → likelier to sort earlier.
// key = -ln(U)/w, ascending. Pure per call except for Math.random (the whole point —
// a fresh order each session). Used to bias the studied sample toward most-overdue.
function weightedShuffle(items, weightFn) {
  return items
    .map((x) => ({ x, key: -Math.log(Math.random() + 1e-9) / Math.max(1e-6, weightFn(x)) }))
    .sort((a, b) => a.key - b.key)
    .map((o) => o.x);
}

export function pickPool(hskLevels, srsMap, count = 12, focusSkill = null, weakOnly = false, singleWordId = null, focusDrill = null, refreshOnly = false) {
  // Single-word focus: drill one word across its lightweight renderable skills
  // (recall always, + reading if it has a sentence, + listening, + phonetics if
  // a tone pair is possible). Heavier Writing/Production are left out to keep
  // the mini-session snappy.
  // Levels the user may actually study, honouring HSK selection + paywall.
  const allowed = allowedHskLevels(hskLevels);

  if (singleWordId) {
    const w = vocab.find(v => v.id === singleWordId);
    if (!w) return [];
    // "Study this word" must respect level selection / paywall, just like the
    // main pool — otherwise Library becomes a backdoor into locked HSK levels.
    if (!allowed.includes(w.hsk)) return [];
    const sample = sentences[w.id]?.[0] || sentences[w.hanzi]?.[0];
    const modes = ['recall'];
    if (sample) modes.push('reading');
    modes.push('listening');
    if (makeMultiTonePair(w.pinyin)) modes.push('phonetics');
    return modes.map(mode => ({ word: w, mode }));
  }

  const levels = new Set(allowed);
  let all = vocab.filter(v => levels.has(v.hsk));
  if (weakOnly) {
    const weak = new Set(weakIds(srsMap));
    all = all.filter(v => weak.has(v.id));
  } else if (refreshOnly) {
    const forgotten = new Set(forgottenIds(srsMap));
    all = all.filter(v => forgotten.has(v.id));
  }

  // Studied-word set (lastSeen>0), closed over by the number-time gate below so a
  // number is never dictated before its digits/category words are known. Same set
  // the runner threads into the comprehensible-input cards.
  const studiedSet = buildStudiedIdSet(srsMap);

  // Can this word render as the given drill mode? Reading needs a sample
  // sentence; the opposite/antonym drill needs a resolvable antonym; the
  // synonym drill a same-meaning variant; phonetics a usable tone pair; writing
  // a hanzi. recall/listening/production render for every word.
  const canRenderMode = (w, mode, sample) =>
    mode === 'reading'   ? !!sample :
    mode === 'antonym'   ? antonymsFor(w).length > 0 :
    mode === 'synonym'   ? synonymsFor(w).length > 0 :
    mode === 'phonetics' ? !!makeMultiTonePair(w.pinyin) :
    mode === 'writing'   ? !!(w.hanzi && w.hanzi.length > 0) :
    mode === 'char-meaning' ? !!charMeaningTarget(w) :
    mode === 'cloze'     ? !!clozeSample(w) :
    // Only true nouns take a classifier — the auto-generated map has a little
    // non-noun noise (verbs/adjectives), so require the noun type too.
    mode === 'measure-word' ? (w.type === 'noun' && measureWordKeys(w).length > 0) :
    mode === 'context'   ? !!clozeSample(w) :
    mode === 'collocation' ? collocationPairsFor(w).length > 0 :
    mode === 'word-family' ? !!wordFamilyFor(w) :
    mode === 'radical-quiz' ? !!radicalForWord(w) :
    mode === 'radical-spot' ? !!radicalForWord(w) :
    mode === 'char-disc' ? !!confusableFoilFor(w) :
    mode === 'char-pick' ? !!pickCharDistractors(w) :
    mode === 'component-build' ? !!buildWordParts(w) :
    mode === 'grammar'   ? !!grammarInfoFor(w) :
    mode === 'listen-sentence' ? !!listeningSentence(w) :
    mode === 'listen-choice' ? soundAlikeFoils(w).length >= 2 :
    mode === 'dictation' ? !!dictationChars(w) :
    // Numbers & time: only anchor words (digits, 点, 月/号, 块/毛, 星期, …) whose
    // prerequisite words (digits + the category's own words) are all studied.
    mode === 'number-time' ? (isNumberTimeAnchor(w) && numberTimePrereqsStudied(w, studiedSet)) :
    // Sentence builder: a comprehensible sentence that segments to 3–8 word tiles.
    mode === 'sentence-builder' ? !!sentenceBuilderSample(w, studiedSet) :
    // Sentence shadow: a comprehensible sentence exists to hear-and-repeat.
    mode === 'sentence-shadow' ? !!sentenceShadowSample(w, studiedSet) :
    // Register: a curated near-synonym item is anchored to this word.
    mode === 'register' ? registerItemsFor(w).length > 0 :
    // recall-produce (meaning→Chinese) renders for every word, like recall.
    true;

  // Smart-mix renderability is keyed by the SKILL that surfaced a card; reading
  // there folds in the antonym/synonym variants (reassigned to those modes below).
  const canRender = (w, skill, sample) =>
    skill === 'reading' ? (!!sample || antonymsFor(w).length > 0 || synonymsFor(w).length > 0)
                        : canRenderMode(w, skill, sample);

  // Cumulative items studied drives which drills the learner has unlocked, so
  // neither a Mixed session nor Smart Mix surfaces a drill they haven't earned.
  const itemsStudied = getItemsStudied(srsMap);

  // Resolve the focus into a concrete set of allowed card modes. A specific
  // drill → just its mode; a skill → all of its UNLOCKED drill modes blended.
  const focusModes = focusDrill
    ? (getDrill(focusDrill)?.mode ? [getDrill(focusDrill).mode] : null)
    : focusSkill
      ? (liveModesForSkill(focusSkill, itemsStudied).length ? liveModesForSkill(focusSkill, itemsStudied) : [focusSkill])
      : null;

  // Newcomer "slow lift-off": ONLY the default Smart Mix path (no focus drill, no
  // focus skill, not weak/refresh) softens for a brand-new learner. Focus/weak/refresh
  // and single-word sessions are untouched (isNewcomer is false for all of them), so
  // skill-focused launches still bypass the gentle mode gate and the new-word ramp.
  const isNewcomer = itemsStudied < NEWCOMER_ITEMS_STUDIED_MAX
    && !focusModes && !weakOnly && !refreshOnly && !focusDrill;

  // For a focused session, restrict the candidate pool to words at least one
  // focus mode can render BEFORE sampling — otherwise a rare drill (synonyms,
  // opposites) filtered out of a 12-word sample yields a 1-card session.
  if (focusModes) {
    all = all.filter(w => {
      const sample = sentences[w.id]?.[0] || sentences[w.hanzi]?.[0];
      return focusModes.some(m => canRenderMode(w, m, sample));
    });
  }

  function dueScore(w) {
    const card = srsMap[w.id];
    if (!card) return null;
    // Lowest nextReview wins (most overdue first).  Skip skills the user hasn't started.
    let minNext = Infinity;
    for (const s of SKILLS) {
      const sk = card[s.key];
      if (sk && sk.repetitions > 0 && sk.nextReview) {
        if (sk.nextReview < minNext) minNext = sk.nextReview;
      }
    }
    return Number.isFinite(minNext) ? minNext : null;
  }

  const now = Date.now();

  const studiedWithDue = all
    .map(w => ({ w, due: dueScore(w) }))
    .filter(x => x.due !== null)
    .sort((a, b) => a.due - b.due); // most overdue first

  const fresh = all.filter(w => !srsMap[w.id]);
  if (isNewcomer) {
    // Curated first-words ordering: starter-list words lead in list order (easiest
    // first), the remainder trails in random order. Shuffle first, then a STABLE sort
    // by starter rank — V8's sort is stable, so non-starter words (rank Infinity) keep
    // their shuffled order behind the ranked starters. The final merged-pool shuffle
    // (below) is skipped for newcomers so this order survives to the served cards.
    fresh.sort(() => Math.random() - 0.5);
    fresh.sort((a, b) => starterRankOf(a) - starterRankOf(b));
  } else {
    fresh.sort(() => Math.random() - 0.5);
  }

  // Learning-in-progress: words that HAVE an srsMap entry (already met — a study
  // teach card was shown, or they were seen in a tale) but whose every skill track
  // is still at repetitions 0, so dueScore() returns null. These fall through BOTH
  // primary buckets — `studiedWithDue` (needs a reps>0 track) and `fresh` (needs NO
  // entry) — so before this they were orphaned: never re-served, never earning a
  // first graded rep. The daily ring / streak / "Studied" / "Due" counters therefore
  // never moved (they key off graded reps) while `discovered` (lastSeen>0) kept
  // climbing — exactly the post-reset report. We rescue them here and fold them into
  // the studied portion of the blend below so the learner consolidates met words
  // instead of endlessly discovering new ones. An `introduced===true` word is in
  // introducedAtStart, so it renders as a GRADED card (not a teach card); a merely
  // tale-seen word (lastSeen>0, introduced false) correctly still gets its first
  // teach card. Excludes weakOnly/refreshOnly, which own their own filtered pools.
  const introducedUngraded = (weakOnly || refreshOnly)
    ? []
    : all.filter(w => {
        const card = srsMap[w.id];
        return !!card && dueScore(w) === null
          && (card.introduced === true || (card.lastSeen || 0) > 0);
      });

  // A drill picked explicitly from the All-drills list is AIMED practice: only
  // words the learner has already been TAUGHT (introduced), drilled in that one
  // mode. Never inject fresh vocabulary here — a first-encounter teach card would
  // read as an unwanted "smart mix" rather than focused practice. Order due-first,
  // then top up with introduced-but-not-yet-due words so a short aimed session
  // still fills out; if too few words are introduced the session is simply shorter
  // (or, rarely, empty). focusSkill / Mixed keep the 70/30 studied+fresh blend.
  let merged;
  if (refreshOnly) {
    // Refresh CANNOT use the due/fresh blend below. A forgotten word (isWordForgotten)
    // is by definition everStudied && !mastered && !isStudied — i.e. EVERY skill track
    // has lapsed back to repetitions 0. dueScore only counts tracks with reps > 0, so it
    // returns null for every forgotten word → none survive `studiedWithDue`; and each
    // forgotten word HAS an srsMap entry → none survive `fresh` either. The blend would
    // yield an empty session despite a positive "To refresh" count. So take the forgotten
    // pool (`all`, already filtered to forgottenIds above) directly. Shuffle before the
    // slice so when there are more lapsed words than fit one session, a different subset
    // rotates in each time — the rest come back next session. Never top up with fresh
    // vocab: refresh is strictly "bring back what slipped".
    merged = [...all].sort(() => Math.random() - 0.5).slice(0, count);
  } else if (focusDrill) {
    merged = all
      .filter(w => srsMap[w.id]?.introduced === true)
      .map(w => ({ w, due: dueScore(w) }))
      .sort((a, b) => (a.due ?? Infinity) - (b.due ?? Infinity)) // due-first, unstarted last
      .slice(0, count)
      .map(x => x.w);
  } else {
    // 70% studied, 30% fresh. The studied slice is no longer a deterministic
    // top-N (which re-served the same words every session); instead we widen the
    // due candidates to a window and SAMPLE from it, biased toward most-overdue,
    // so consecutive sessions rotate through the due set while real debt still lands.
    // Newcomer ramp: reserve only `freshCap` slots for brand-new words and let the
    // rest fill from studied/introduced, so freed slots back-fill reviews instead of
    // flooding the learner with new vocabulary. ≥ NEWCOMER_ITEMS_STUDIED_MAX → legacy 70%.
    const newcomerFreshCap = itemsStudied < NEWCOMER_RAMP_STEP
      ? NEWCOMER_FRESH_CAP_EARLY
      : NEWCOMER_FRESH_CAP_MID;
    const studyTarget = isNewcomer
      ? Math.max(0, count - newcomerFreshCap)
      : Math.ceil(count * 0.7);

    // Annotate each due candidate with its overdue depth and a soft freshness
    // demotion. genuinelyOverdue (debt beyond the margin) overrides the cooldown —
    // SRS debt always wins over freshness.
    const ranked = studiedWithDue.map(x => {
      const overdueMs = now - x.due;
      const genuinelyOverdue = overdueMs > OVERDUE_MARGIN_MS;
      const lastSeen = srsMap[x.w.id]?.lastSeen || 0;
      const recentlySeen = (now - lastSeen) < RECENT_SEEN_COOLDOWN_MS;
      const demote = recentlySeen && !genuinelyOverdue;
      return { ...x, overdueMs, genuinelyOverdue, demote };
    });
    // Order for the window: non-demoted before recently-seen, then most-overdue first.
    // studiedWithDue was already due-ascending, so this just sinks the cooled-down set.
    ranked.sort((a, b) => (Number(a.demote) - Number(b.demote)) || (a.due - b.due));

    // Widen the draw pool beyond the target so the sample has room to vary, but keep
    // it bounded (so we don't weight-shuffle the entire studied vocab every call).
    const windowSize = Math.min(
      ranked.length,
      Math.max(studyTarget, Math.ceil(studyTarget * STUDIED_WINDOW_FACTOR)),
    );
    const windowPool = ranked.slice(0, windowSize);

    // Overdue debt is force-included first (weight-shuffled among itself so which
    // overdue words lead varies), then the remaining slots are filled from the rest,
    // biased toward more-overdue and away from the recently-seen demotees.
    const overdueDays = (x) => Math.max(0, x.overdueMs) / 86400000;
    const debt = windowPool.filter(x => x.genuinelyOverdue);
    const rest = windowPool.filter(x => !x.genuinelyOverdue);
    const chosen = [];
    // 1. Genuine overdue debt leads — real SRS debt always beats freshness.
    for (const x of weightedShuffle(debt, x => 1 + overdueDays(x))) {
      if (chosen.length >= studyTarget) break;
      chosen.push(x);
    }
    // 2. Learning-in-progress before new discovery. These met-but-ungraded words have
    //    no schedule, so they're effectively always available; serving them here (as
    //    part of the studied portion, ahead of brand-new `fresh`) is what earns them
    //    their first graded rep and stops the "study forever, nothing counts" orphan
    //    bug. Shuffled so a backlog rotates across sessions rather than always leading
    //    with the same ids. Only `.w` is read downstream, so a bare { w } wrapper is
    //    enough to match the { w, due, … } shape the debt/rest entries use.
    for (const w of [...introducedUngraded].sort(() => Math.random() - 0.5)) {
      if (chosen.length >= studyTarget) break;
      chosen.push({ w });
    }
    // 3. Remaining slots: not-yet-due studied reviews (served ahead of schedule),
    //    biased toward more-overdue and away from the recently-seen demotees.
    for (const x of weightedShuffle(rest, x => (x.demote ? 0.15 : 1 + overdueDays(x)))) {
      if (chosen.length >= studyTarget) break;
      chosen.push(x);
    }

    const studiedPart = chosen.map(x => x.w);
    const remainingSlots = Math.max(0, count - studiedPart.length);
    if (isNewcomer) {
      // Cap brand-new words at the ramp limit, but never yield a too-short session:
      // when studied/introduced can't fill the floor, allow fresh past the cap up to
      // NEWCOMER_MIN_SESSION (a truly-zero account thus gets ~6 gentle intro cards, not
      // an insultingly short one). Lead with the curated fresh order so the FIRST cards
      // served are the easiest starter words; reviews follow.
      const floorNeed = NEWCOMER_MIN_SESSION - studiedPart.length;
      const freshTake = Math.min(
        remainingSlots,
        Math.max(newcomerFreshCap, floorNeed),
      );
      const freshPart = fresh.slice(0, Math.max(0, freshTake));
      merged = [...freshPart, ...studiedPart].slice(0, count);
    } else {
      const freshPart = fresh.slice(0, remainingSlots);
      merged = [...studiedPart, ...freshPart].slice(0, count);
    }
  }
  // Light shuffle so we don't always lead with the most overdue — but a newcomer's
  // curated fresh-first order is preserved (skipping the shuffle) so easiest leads.
  const shuffled = isNewcomer ? merged : [...merged].sort(() => Math.random() - 0.5);

  // For focused sessions, keep only words at least one focus mode can render.
  // (The candidate pool was already pre-filtered above; this guards the sample.)
  const filteredForFocus = focusModes
    ? shuffled.filter(w => {
        const sample = sentences[w.id]?.[0] || sentences[w.hanzi]?.[0];
        return focusModes.some(m => canRenderMode(w, m, sample));
      })
    : shuffled;

  // Drive the drill from the skill that's actually DUE for each word (see
  // drillSkillPrefs), not a random split — so reviewing a word advances and
  // clears the skill that surfaced it. Interleave to avoid repeating a mode
  // back-to-back when the word offers another due/weak skill, but never demote
  // a due skill to recall just to break a streak (that was the old bug).
  let prev = null;
  // Writing pacing state, threaded through the sequential map: a per-session cap and
  // a per-HANZI dedup set so we never trace the same character twice (even across two
  // meaning-entries that share a hanzi). See WRITING_PER_SESSION_CAP / WRITING_PROMOTE_P.
  let writingCount = 0;
  const writingHanziSeen = new Set();
  const canWrite = (w) =>
    writingCount < WRITING_PER_SESSION_CAP && !!w.hanzi && !writingHanziSeen.has(w.hanzi);
  // Phonetics blend pacing: one shared per-session cap covers both the injected card
  // and (for a newcomer) a naturally-due phonetics card — see the assignment loop below.
  let phoneticsCount = 0;
  const canPhonetics = () => phoneticsCount < PHONETICS_PER_SESSION_CAP;
  return filteredForFocus.map((w) => {
    const sample = sentences[w.id]?.[0] || sentences[w.hanzi]?.[0];
    // Focused session: pick a renderable mode from the focus set. With a single
    // drill that's its one mode; with a blended skill, rotate so the same drill
    // doesn't repeat back-to-back when another renders for this word.
    if (focusModes) {
      const renderable = focusModes.filter(m => canRenderMode(w, m, sample));
      let mode = renderable[0] || 'recall';
      if (mode === prev && renderable.length > 1) mode = renderable[1];
      prev = mode;
      return { word: w, mode };
    }
    // Newcomer gate: restrict the surfaced skill to recall/reading/listening so a
    // barely-started phonetics/writing/production track can't steal an early card.
    // Anything filtered out falls through to the always-renderable recall fallback.
    const prefs = drillSkillPrefs(srsMap[w.id], now)
      .filter(s => canRender(w, s, sample))
      // Newcomers only keep recall/reading/listening/phonetics, and — since the
      // antonym/synonym fallback for a sample-less reading skill is gated off below —
      // reading only survives when there's an actual sentence to read (else it falls to
      // recall). Phonetics survives only once the learner has a footing (below
      // PHONETICS_MIN_STUDIED a newcomer sees no phonetics at all); the per-session cap
      // is applied where the card is assigned, not here.
      .filter(s => !isNewcomer || (
        NEWCOMER_MODES.has(s)
        && (s !== 'reading' || !!sample)
        && (s !== 'phonetics' || itemsStudied >= PHONETICS_MIN_STUDIED)
      ));
    const renderable = prefs.length ? prefs : ['recall'];
    let mode = renderable[0];
    if (mode === prev && renderable.length > 1) mode = renderable[1];
    // A writing card surfaced by a genuinely-due writing track still respects the
    // per-session cap and per-hanzi dedup: a second meaning-entry of the same character
    // would only re-trace identical strokes, so demote it to the next renderable skill.
    if (mode === 'writing' && !canWrite(w)) {
      mode = renderable.find(m => m !== 'writing') || 'recall';
    }
    // Newcomer phonetics clamp: a naturally-due phonetics track surfaced above (now that
    // phonetics ∈ NEWCOMER_MODES) is fine for the first one, but a run of them must not
    // flood a gentle session — past the per-session cap, demote to the next renderable
    // non-phonetics skill. Veterans (isNewcomer false) keep their phonetics reviews
    // uncapped; the cap for them only bounds the injected card below.
    if (mode === 'phonetics' && isNewcomer && !canPhonetics()) {
      mode = renderable.find(m => m !== 'phonetics') || 'recall';
    }
    // Reading-skill review on a word with an opposite or a same-meaning variant
    // becomes the antonym/synonym drill: always when there's no sentence to read,
    // and half the time when there is, so the variants stay in rotation — but only
    // once the learner has unlocked that variant drill.
    if (!isNewcomer && mode === 'reading') {
      const variants = [];
      if (antonymsFor(w).length > 0 && isDrillUnlocked(VARIANT_DRILL_BY_MODE.antonym, itemsStudied)) variants.push('antonym');
      if (synonymsFor(w).length > 0 && isDrillUnlocked(VARIANT_DRILL_BY_MODE.synonym, itemsStudied)) variants.push('synonym');
      if (variants.length && (!sample || Math.random() < 0.5)) {
        mode = variants[Math.floor(Math.random() * variants.length)];
      }
    }
    // The recall slot is the always-available fallback (every studied word lands
    // here when no other skill is due/started), so it's also where we fold in
    // variants that should spread across the whole vocabulary rather than the few
    // words with a started track. Each is gated by unlock + renderability:
    //   • recall-produce — generative meaning→Chinese, trains active recall.
    //   • writing        — trace the character by hand; needs a hanzi. Folding it
    //     here (vs. drillSkillPrefs, which only surfaces started tracks) is what
    //     lets the writing card rotate across studied words instead of being
    //     trapped on whichever chars first got a writing rep.
    // Both count as recall reps for the back-to-back guard. We pick at most one so
    // the slot still mostly stays plain recall.
    if (!isNewcomer && mode === 'recall') {
      const recallVariants = [];
      if (isDrillUnlocked(RECALL_PRODUCE_DRILL, itemsStudied)) recallVariants.push('recall-produce');
      if (canWrite(w) && isDrillUnlocked(WRITING_DRILL, itemsStudied)) recallVariants.push('writing');
      if (recallVariants.length && Math.random() < 0.5) {
        mode = recallVariants[Math.floor(Math.random() * recallVariants.length)];
      }
    }
    // First writing rep for newly-learned hanzi. drillSkillPrefs only surfaces
    // skills the word has ALREADY started, so a freshly-learned character whose
    // writing track is still empty would only ever reach a writing card through
    // the recall-fallback slot above — which a word with other due skills rarely
    // hits. So here, independent of the surfaced mode, give a hanzi-bearing word
    // with an unstarted writing track a chance to earn its first writing rep.
    // Gated by unlock + hanzi (per the design rules) and kept to a modest
    // probability so we don't make the session writing-heavy. We never override a
    // recall-variant (recall-produce/writing already handled above) so that path
    // doesn't regress, and never an already-due skill's own review.
    if (!isNewcomer
        && mode !== 'writing' && mode !== 'recall-produce'
        && canWrite(w)
        && isDrillUnlocked(WRITING_DRILL, itemsStudied)) {
      const wTrack = srsMap[w.id]?.writing;
      const writingStarted = (wTrack?.repetitions || 0) > 0;
      // Only promote when this word's surfaced skill isn't itself overdue — an
      // unstarted writing track shouldn't steal a card from a skill the learner
      // actually owes a review on. drillSkillPrefs puts due skills first, so a
      // non-due word lands on 'recall' (or a started-but-not-due skill).
      const surfacedDue = (() => {
        const sk = srsMap[w.id]?.[modeToSkill(mode)];
        return sk && (sk.repetitions || 0) > 0 && sk.nextReview && sk.nextReview <= now;
      })();
      if (!writingStarted && !surfacedDue && Math.random() < WRITING_PROMOTE_P) {
        mode = 'writing';
      }
    }
    // Listening review steps up beyond the isolated word half the time once the
    // learner has earned a richer listening drill — whole-sentence comprehension
    // and/or "which word did you hear" discrimination — so Smart Mix trains
    // connected speech and fine sound contrasts, not only isolated recognition.
    if (!isNewcomer && mode === 'listening') {
      const variants = [];
      if (listeningSentence(w) && isDrillUnlocked(LISTEN_SENTENCE_DRILL, itemsStudied)) variants.push('listen-sentence');
      if (soundAlikeFoils(w).length >= 2 && isDrillUnlocked(LISTEN_CHOICE_DRILL, itemsStudied)) variants.push('listen-choice');
      if (dictationChars(w) && isDrillUnlocked(DICTATION_DRILL, itemsStudied)) variants.push('dictation');
      if (variants.length && Math.random() < 0.5) {
        mode = variants[Math.floor(Math.random() * variants.length)];
      }
    }
    // Phonetics blend (Layer 2): fold ONE word-anchored tone-pair card into the session
    // by converting a plain, non-due studied card. Mirrors the writing-promotion block —
    // fires independently of the surfaced skill, gated by the per-session cap, a
    // probability, renderability (a usable tone pair), and a footing (itemsStudied ≥
    // PHONETICS_MIN_STUDIED). It only ever lands on a studied/introduced word already in
    // the pool — never a fresh/teach word (no srsMap entry, or seen-but-not-taught) — so
    // it consumes a studied slot and leaves the newcomer fresh-cap math untouched. It
    // never steals a card from a due review (surfacedDue) — that overdue skill keeps its
    // slot. This is what introduces tone pairs to a newcomer with no phonetics reps yet;
    // for a veteran it only tops up sessions with no natural phonetics (a natural one
    // already consumed the cap). Its own `prev` bucket keeps it off another phonetics
    // card's heels. Runs for newcomers and veterans alike.
    if (mode !== 'phonetics' && mode !== 'writing' && mode !== 'recall-produce'
        && canPhonetics()
        && prev !== 'phonetics'
        && itemsStudied >= PHONETICS_MIN_STUDIED
        && !!makeMultiTonePair(w.pinyin)
        && (srsMap[w.id]?.introduced === true || isStudied(srsMap[w.id]))) {
      const surfacedDue = (() => {
        const sk = srsMap[w.id]?.[modeToSkill(mode)];
        return sk && (sk.repetitions || 0) > 0 && sk.nextReview && sk.nextReview <= now;
      })();
      if (!surfacedDue && Math.random() < PHONETICS_INJECT_P) {
        mode = 'phonetics';
      }
    }
    // Book the writing card against the session cap + per-hanzi dedup. At most one
    // writing assignment can survive per word (every promotion path above guards on
    // canWrite / mode !== 'writing'), so a single tally here can't double-count.
    if (mode === 'writing') {
      writingCount++;
      writingHanziSeen.add(w.hanzi);
    }
    // Book the phonetics card against the session cap — covers BOTH the injected card and
    // (for a newcomer) a naturally-due one. A veteran's natural phonetics also books here,
    // so once one phonetics card lands the injection is pre-empted for the rest of the
    // session (a veteran's due phonetics reviews are never demoted, only counted).
    if (mode === 'phonetics') phoneticsCount++;
    prev = (mode === 'antonym' || mode === 'synonym') ? 'reading'
         : (mode === 'recall-produce' || mode === 'writing') ? 'recall'
         : (mode === 'listen-sentence' || mode === 'listen-choice' || mode === 'dictation') ? 'listening'
         : mode;
    return { word: w, mode };
  });
}

// Seed the skill tracks a teach card EXPOSES (Layer 2). Recall is always seeded — the
// word enters the Library and is marked introduced. Phonetics is seeded too when the
// word supports a tone pair, so the phonetics skill reads as "exposed" on the radar /
// Library without granting a rep. markSeen only ever stamps lastSeen (never repetitions),
// and the top-level lastSeen rollup deliberately excludes phonetics, so this can neither
// inflate studied / rank / streak nor make drillSkillPrefs surface phonetics (that still
// requires reps > 0). Idempotent: markSeen no-ops once a track is already seen + introduced.
function seedTeachSkills(word) {
  if (!word) return;
  markSeen(word.id, 'recall');
  if (makeMultiTonePair(word.pinyin)) markSeen(word.id, 'phonetics');
}

// Hints approximate the real per-skill SM-2 schedule (see sm2UpdateTuned / SKILL_SRS_PARAMS
// in src/utils/srs.js): again resets to now (same session), hard drops to a 1-day interval,
// good/easy grow in days (good ~1 day then ×3+; easy the same but ease climbs faster, so
// intervals stretch further with each success). Kept short and day-scale, never "minutes".
const RATINGS = [
  { key: 'again', label: 'Again',  color: 'var(--mn-danger)',  hint: 'Right away' },
  { key: 'hard',  label: 'Hard',   color: 'var(--mn-warn)',    hint: 'Tomorrow' },
  { key: 'good',  label: 'Good',   color: 'var(--mn-success)', hint: 'A few days' },
  { key: 'easy',  label: 'Easy',   color: 'var(--mn-tint)',    hint: 'Longer' },
];

export const MODE_LABEL = {
  recall:     { eyebrow: 'Recall',     tint: 'var(--mn-skill-recall)' },
  'recall-produce': { eyebrow: 'Recall', tint: 'var(--mn-skill-recall)' },
  listening:  { eyebrow: 'Listening',  tint: 'var(--mn-skill-listening)' },
  'listen-sentence': { eyebrow: 'Listening', tint: 'var(--mn-skill-listening)' },
  'listen-choice': { eyebrow: 'Listening', tint: 'var(--mn-skill-listening)' },
  dictation:  { eyebrow: 'Listening', tint: 'var(--mn-skill-listening)' },
  reading:    { eyebrow: 'Reading',    tint: 'var(--mn-skill-reading)' },
  antonym:    { eyebrow: 'Opposite',   tint: 'var(--mn-skill-reading)' },
  synonym:    { eyebrow: 'Same meaning', tint: 'var(--mn-skill-reading)' },
  phonetics:  { eyebrow: 'Phonetics',  tint: 'var(--mn-skill-phonetics)' },
  writing:    { eyebrow: 'Writing',    tint: 'var(--mn-skill-writing)' },
  production: { eyebrow: 'Production', tint: 'var(--mn-skill-production)' },
  'char-meaning': { eyebrow: 'Character', tint: 'var(--mn-skill-recall)' },
  cloze:      { eyebrow: 'Cloze',      tint: 'var(--mn-skill-reading)' },
  'measure-word': { eyebrow: 'Measure word', tint: 'var(--mn-skill-recall)' },
  context:    { eyebrow: 'In context', tint: 'var(--mn-skill-reading)' },
  collocation: { eyebrow: 'Collocation', tint: 'var(--mn-skill-production)' },
  'word-family': { eyebrow: 'Word family', tint: 'var(--mn-skill-reading)' },
  'radical-quiz': { eyebrow: 'Radical', tint: 'var(--mn-skill-writing)' },
  'char-disc': { eyebrow: 'Look-alikes', tint: 'var(--mn-skill-reading)' },
  'char-pick': { eyebrow: 'Pick character', tint: 'var(--mn-skill-writing)' },
  'radical-spot': { eyebrow: 'Spot the radical', tint: 'var(--mn-skill-writing)' },
  'component-build': { eyebrow: 'Build the word', tint: 'var(--mn-skill-writing)' },
  grammar:    { eyebrow: 'Grammar',    tint: 'var(--mn-skill-reading)' },
  'number-time': { eyebrow: 'Numbers',  tint: 'var(--mn-skill-listening)' },
  'sentence-builder': { eyebrow: 'Build sentence', tint: 'var(--mn-skill-reading)' },
  'sentence-shadow': { eyebrow: 'Shadow', tint: 'var(--mn-skill-production)' },
  register:   { eyebrow: 'Register',   tint: 'var(--mn-skill-production)' },
};

// Quiet context line shown directly ABOVE the Again/Hard/Good/Easy row after a
// card is revealed, so the learner always knows WHICH dimension they're rating as
// Smart Mix interleaves drill types (did I recall the MEANING? hear it? get the
// STROKE ORDER?). Keyed by `mode` — the single source of truth for the reveal+rate
// prompt. Only reveal+rate modes need an entry; the self-graded MC modes never
// show this row, and the lookup stays TOTAL via RATING_QUESTION_FALLBACK. Keep
// each line ≤ ~40 chars and in the app's quiet tone.
// Each prompt is stored as segments — {pre, key, post} — so the renderer can BOLD
// the whole line and COLOUR just the assessed dimension (`key`) in the mode's
// tint. `key` is the one word that changes what's being rated (recall / ear /
// stroke order / say …). Keep pre+key+post ≤ ~40 chars and phrased as a plain,
// general-audience self-assessment question (no jargon like "produce").
const RATING_QUESTION_FALLBACK = { pre: 'How well did you ', key: 'know', post: ' it?' };
const MODE_RATING_QUESTION = {
  recall:            { pre: 'How well did you ', key: 'recall', post: ' the meaning?' },
  'recall-produce':  { pre: 'How well did you ', key: 'remember', post: ' the word?' },
  listening:         { pre: 'How well did you understand by ', key: 'ear', post: '?' },
  'listen-sentence': { pre: 'How well did you understand by ', key: 'ear', post: '?' },
  reading:           { pre: 'How well did you ', key: 'read', post: ' it?' },
  cloze:             { pre: 'How well did you ', key: 'read', post: ' it?' },
  grammar:           { pre: 'How well did you ', key: 'read', post: ' it?' },
  writing:           { pre: 'How well did you know the ', key: 'stroke order', post: '?' },
  production:        { pre: 'How well did you ', key: 'say', post: ' it?' },
  'char-meaning':    { pre: 'How well did you know the ', key: 'character', post: '?' },
  'radical-quiz':    { pre: 'How well did you know the ', key: 'radical', post: '?' },
  'sentence-shadow': { pre: 'How close was your ', key: 'pronunciation', post: '?' },
};

// Segments for the reveal+rate context line — falls back for any mode without an
// explicit entry so the row never renders a blank prompt.
export function ratingQuestionParts(mode) {
  return MODE_RATING_QUESTION[mode] || RATING_QUESTION_FALLBACK;
}

// Total lookup — the full prompt string. Kept for callers/tests that want the
// whole line (length + phrasing guarantees live against this).
export function ratingQuestion(mode) {
  const { pre, key, post } = ratingQuestionParts(mode);
  return `${pre}${key}${post}`;
}

function SpeakerGlyph({ size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none">
      <path d="M3 5.5h2.5l3-2.5v10l-3-2.5H3v-5z" fill="currentColor" />
      <path d="M11 6.5c.8.8.8 2.2 0 3M12.5 5c1.5 1.5 1.5 4.5 0 6"
        stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" fill="none" />
    </svg>
  );
}

// The headword hanzi IS the play-audio affordance: tapping the character replays
// its recording (no separate speaker icon — the drill's audio is reachable by
// tapping the hanzi or via the keyboard Q/W keys, and it auto-plays on present).
// Pass the usual `mn-hanzi-hero` sizing classes via `className`, or a custom
// `hanziStyle` for the smaller (non-hero) variants.
function HanziHero({ hanzi, onPlay, className, hanziStyle, speaking = false }) {
  return (
    <button
      onClick={onPlay}
      aria-label={`Play pronunciation of ${hanzi}`}
      className={`${className || ''}${speaking ? ' mn-speaking' : ''}`}
      // No inline background: let the .mn-speaking filled wash show through when
      // playing. The button reset already makes it transparent when not speaking.
      style={{ display: 'inline-flex', alignItems: 'center', cursor: 'pointer', ...hanziStyle }}
    >
      {hanzi}
    </button>
  );
}

// The headword pinyin as a plain (no-glyph) label — the play affordance now lives
// on the hanzi (see HanziHero), so this stays a quiet label. Still tappable to
// replay audio, but it no longer carries the only speaker icon on the card.
function PinyinLabel({ hanzi, pinyin, onPlay, fontSize = 18 }) {
  return (
    <button
      onClick={onPlay || (() => speak(hanzi))}
      aria-label={`Play pronunciation of ${hanzi}`}
      className="mn-mono"
      style={{ background: 'transparent', color: 'var(--mn-text-2)', fontSize, fontWeight: 500 }}
    >
      {pinyin}
    </button>
  );
}

// An example-sentence line: tapping the HANZI (the line you read) plays the WHOLE
// sentence; the pinyin is a plain caption below. No speaker icon — the hanzi
// itself is the play affordance (and the sentence auto-plays / replays on the E
// key).
function SentenceLine({ zh, py, hanziStyle, style, onPlay, speaking = false }) {
  return (
    <div style={style}>
      <button
        onClick={onPlay || (() => speakSentence(zh))}
        aria-label="Play sentence"
        style={{ display: 'flex', alignItems: 'flex-start', background: 'transparent',
          textAlign: 'left', width: '100%', cursor: 'pointer' }}
      >
        <span className={`mn-hanzi${speaking ? ' mn-speaking' : ''}`} style={{ fontSize: 28, lineHeight: 1.45, ...hanziStyle }}>{zh}</span>
      </button>
      {py && (
        <div className="mn-mono" style={{ color: 'var(--mn-text-2)', fontSize: 16, fontWeight: 500, marginTop: 4 }}>{py}</div>
      )}
    </div>
  );
}

function Reveal({ word, sample, listening = false, hideSample = false,
  onPlayWord, speakingWord = false, onPlaySentence, speakingSentence = false }) {
  return (
    <div className="mn-enter" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
      {/* Listening reveal is the first place the hanzi appears, so the speaker
          affordance lives to its LEFT here. In the non-listening cards the prompt
          already shows a HanziHero above, so the reveal pinyin stays a plain label. */}
      {listening && (
        <HanziHero
          hanzi={word.hanzi}
          onPlay={onPlayWord || (() => speak(word.hanzi))}
          speaking={speakingWord}
          hanziStyle={{ fontSize: 88, fontWeight: 300, lineHeight: 1, fontFamily: 'var(--mn-font-hanzi)', color: 'var(--mn-text)' }}
        />
      )}
      <PinyinLabel hanzi={word.hanzi} pinyin={word.pinyin} />
      <div className="mn-title-2">{word.english}</div>
      {sample && !hideSample && (
        <div style={{ marginTop: 18, padding: '14px 16px', borderRadius: 12,
          background: 'var(--mn-surface-2)', width: '100%', textAlign: 'left' }}>
          <SentenceLine zh={sample.zh} py={sample.py} style={{ marginBottom: 4 }}
            onPlay={onPlaySentence} speaking={speakingSentence} />
          <div className="mn-gloss">{sample.en}</div>
        </div>
      )}
    </div>
  );
}

function RecallCard({ word, revealed }) {
  const sample = (sentences[word.id] || sentences[word.hanzi] || [])[0];
  // R plays the word (the hero); E plays the example; S slows the word (the
  // card's primary subject is the headword, not the sentence).
  const audio = useCardAudio({
    word: () => speak(word.hanzi, { wait: true }),
    sentence: sample?.zh ? () => speakSentence(sample.zh, { wait: true }) : null,
    slow: () => speak(word.hanzi, { rate: 0.6, wait: true }),
    slowTarget: 'word',
  });
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 18 }}>
      <DrillHeading label="Recall" color="var(--mn-skill-recall)"
        note="Recall the meaning" />
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
        <HanziHero
          hanzi={word.hanzi}
          onPlay={audio.playWord}
          speaking={audio.playing === 'word'}
          className={`mn-hanzi-hero mn-hanzi-hero-${Math.min(5, word.hanzi.length)}`}
        />
        <WordMeta word={word} />
      </div>
      {revealed && <Reveal word={word} sample={sample}
        onPlaySentence={audio.playSentence} speakingSentence={audio.playing === 'sentence'} />}
    </div>
  );
}

// Given a word about to be taught, find an already-discovered sibling meaning —
// another vocabulary sense sharing the SAME hanzi that the learner has already met
// (lastSeen>0 in the session-start snapshot: via study or tale reading). Returns
// that sibling's entry (for its english gloss) or null if this character is wholly
// new. Used to reframe the teach card as "New meaning" instead of "New word".
function priorMeaningOf(word, srsMap) {
  const ids = HANZI_TO_IDS[word.hanzi];
  if (!ids || ids.length < 2 || !srsMap) return null;
  for (const sibId of ids) {
    if (sibId === word.id) continue;
    const e = srsMap[sibId];
    if (e && (e.lastSeen || 0) > 0 && VOCAB_BY_ID[sibId]) return VOCAB_BY_ID[sibId];
  }
  return null;
}

// For the Writing card's "Appears in" panel: every word the learner has already
// met that contains `char` — the glyph being traced lives inside these, so the
// character is anchored in the words it actually builds. "Seen" mirrors the
// Library — lastSeen>0 in the frozen session snapshot (met via study or a tale).
// The focus word is always first (it's on screen) even if its lastSeen hasn't
// stamped yet; the rest follow in a stable order (HSK, then length). The card
// itself caps + randomises this list down to a 2×3 grid.
function seenWordsContaining(char, focusWord, srsMap) {
  const out = focusWord ? [focusWord] : [];
  if (!char) return out;
  const srs = srsMap || {};
  const seen = new Set(out.map(w => w.id));
  const others = [];
  for (const v of vocab) {
    if (seen.has(v.id)) continue;
    if (![...v.hanzi].includes(char)) continue;
    if ((srs[v.id]?.lastSeen || 0) > 0) others.push(v);
  }
  others.sort((a, b) => (a.hsk - b.hsk) || ([...a.hanzi].length - [...b.hanzi].length));
  return out.concat(others);
}

// ── Teach-card connective tissue ─────────────────────────────────────────────
// A first encounter is where encoding strength is set, so the teach card anchors
// the new word to structure the learner already has: (A) an encoding hook —
// component breakdown or a radical mnemonic — and (B) a known-word anchor: a
// word they've already studied that shares a character. Both helpers are pure and
// degrade to null (never an empty block).

// (A) The encoding hook for a new word. Prefers a per-character component
// breakdown (multi-char words in WORD_BREAKDOWN); falls back to the first
// hand-written radical mnemonic on any character; null when neither exists.
// Shape: { kind: 'breakdown', parts: [{char, meaning}] } | { kind: 'radical', char, def } | null
function encodingHookFor(word) {
  const parts = WORD_BREAKDOWN[word.hanzi];
  if (parts && parts.length >= 2) return { kind: 'breakdown', parts };
  const r = radicalForWord(word);
  if (r && r.def && r.def.mnemonic) return { kind: 'radical', ...r };
  return null;
}

// (B) The single best already-studied word that shares a character with the new
// word — "You already know 学 from 学生". Scans each character of the new word for
// sibling vocab the learner has met (lastSeen>0 in the frozen session snapshot),
// excluding same-hanzi sense-siblings (that's the "new meaning" framing, handled
// separately). Ranks by review depth (summed repetitions across skill tracks,
// then recency) and returns the strongest anchor, or null when there's no studied
// neighbour. Shape: { char, word } | null
function knownWordAnchor(word, srsMap) {
  if (!srsMap) return null;
  const chars = [...(word.hanzi || '')];
  if (!chars.length) return null;
  const seenChars = new Set();
  let best = null;
  let bestScore = -1;
  for (const ch of chars) {
    if (seenChars.has(ch)) continue;
    seenChars.add(ch);
    for (const v of vocab) {
      if (v.id === word.id) continue;
      if (v.hanzi === word.hanzi) continue; // same hanzi = a sense-sibling, not an anchor
      if (![...v.hanzi].includes(ch)) continue;
      const e = srsMap[v.id];
      if (!e || !((e.lastSeen || 0) > 0)) continue; // must be studied
      const reps = (e.recall?.repetitions || 0) + (e.reading?.repetitions || 0)
        + (e.listening?.repetitions || 0) + (e.production?.repetitions || 0)
        + (e.writing?.repetitions || 0);
      // Rank by review depth first, then recency; shorter words win ties (a bare
      // 学生 anchors 学 better than a longer compound that merely contains it).
      const score = reps * 1e13 + (e.lastSeen || 0) - [...v.hanzi].length;
      if (score > bestScore) { bestScore = score; best = { char: ch, word: v }; }
    }
  }
  return best;
}

// The secondary "connective" block on the teach card: encoding hook + known-word
// anchor, rendered small and muted below the hanzi/pinyin/meaning stars. Renders
// nothing at all when neither piece is available (graceful degradation — never an
// empty frame or placeholder).
function TeachConnect({ word, srsMap }) {
  const hook = encodingHookFor(word);
  const anchor = knownWordAnchor(word, srsMap);
  if (!hook && !anchor) return null;

  const tint = 'var(--mn-teach)';
  const tokenBg = `color-mix(in oklab, ${tint} 12%, var(--mn-surface-2))`;

  return (
    <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 10 }}>
      {hook && (
        <div style={{ padding: '12px 14px', borderRadius: 12, background: 'var(--mn-surface-2)',
          display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
          <div className="mn-eyebrow">Why it means this</div>
          {hook.kind === 'breakdown' ? (
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
              {hook.parts.map((p, i) => (
                <span key={i} style={{ display: 'inline-flex', alignItems: 'baseline', gap: 5 }}>
                  {i > 0 && <span style={{ color: 'var(--mn-text-3)', fontSize: 13 }}>+</span>}
                  <span className="mn-hanzi" style={{ fontSize: 20, lineHeight: 1,
                    padding: '2px 7px', borderRadius: 7, background: tokenBg, color: 'var(--mn-text)' }}>
                    {p.char}
                  </span>
                  <span className="mn-caption" style={{ color: 'var(--mn-text-2)' }}>{p.meaning}</span>
                </span>
              ))}
            </div>
          ) : (
            <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'center', gap: 8 }}>
              <span className="mn-hanzi" style={{ fontSize: 20, lineHeight: 1,
                padding: '2px 7px', borderRadius: 7, background: tokenBg, color: 'var(--mn-text)', flexShrink: 0 }}>
                {hook.def.form || hook.def.hz}
              </span>
              <span className="mn-caption" style={{ color: 'var(--mn-text-2)', lineHeight: 1.45, textAlign: 'center' }}>
                {hook.def.mnemonic}
              </span>
            </div>
          )}
        </div>
      )}
      {anchor && (
        <div className="mn-caption" style={{ color: 'var(--mn-text-2)', textAlign: 'center', lineHeight: 1.45 }}>
          You already know{' '}
          <span className="mn-hanzi" style={{ fontSize: 15, color: tint, fontWeight: 500 }}>{anchor.char}</span>
          {' '}from{' '}
          <span className="mn-hanzi" style={{ fontSize: 15, color: 'var(--mn-text)' }}>{anchor.word.hanzi}</span>
          {' '}({anchor.word.english}).
        </div>
      )}
    </div>
  );
}

// First-ever encounter with a word: a teach card, not a test. Shows the hanzi,
// then reveals meaning + pinyin + an example so the learner *meets* the word
// instead of being cold-tested on it. There are no Again/Hard/Good/Easy buttons —
// nothing to grade yet — and markSeen() (fired when the card mounts) drops the word
// into the Library immediately. Next time it comes round it's graded like any other
// card. The runner swaps this in for whatever drill the word was assigned, via the
// isIntro branch, so a brand-new word's first contact is always a gentle teach.
//
// `prior` is a sibling meaning entry (same hanzi, different sense) the learner has
// already met. When present this is not a brand-new character but a NEW MEANING of
// a familiar one, so the heading and instruction say so explicitly — anchoring the
// new sense to the one they know rather than pretending it's all fresh.
function IntroCard({ word, revealed, prior, srsMap }) {
  const sample = (sentences[word.id] || sentences[word.hanzi] || [])[0];
  // The new word is the subject: R/S act on it, E plays the example.
  const audio = useCardAudio({
    word: () => speak(word.hanzi, { wait: true }),
    sentence: sample?.zh ? () => speakSentence(sample.zh, { wait: true }) : null,
    slow: () => speak(word.hanzi, { rate: 0.6, wait: true }),
    slowTarget: 'word',
  });
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 18 }}>
      {prior ? (
        <DrillHeading label="New meaning" color="var(--mn-teach)"
          note={`You know ${word.hanzi} as “${prior.english}” — here's a new meaning of it`} />
      ) : (
        <DrillHeading label="New word" color="var(--mn-teach)"
          note="You haven't seen this one yet — meet it" />
      )}
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
        <HanziHero
          hanzi={word.hanzi}
          onPlay={audio.playWord}
          speaking={audio.playing === 'word'}
          className={`mn-hanzi-hero mn-hanzi-hero-${Math.min(5, word.hanzi.length)}`}
        />
        <WordMeta word={word} />
      </div>
      {revealed && (
        <>
          <Reveal word={word} sample={sample}
            onPlaySentence={audio.playSentence} speakingSentence={audio.playing === 'sentence'} />
          {/* Connective tissue — component/radical hook + a known-word anchor —
              stays secondary to the stars above (smaller, muted). Renders nothing
              when the word has neither, so the card stays calm. */}
          <TeachConnect word={word} srsMap={srsMap} />
        </>
      )}
    </div>
  );
}

// Produce-from-meaning recall — the inverse of RecallCard. Shows the English
// meaning; the learner summons the Chinese word from memory, then reveals the
// hanzi, pinyin and audio to self-check. This is the active-recall direction
// (meaning → Chinese) that mirrors how a word is actually produced in use, so it
// grades the recall skill alongside the recognition-direction card.
function RecallProduceCard({ word, revealed }) {
  const sample = (sentences[word.id] || sentences[word.hanzi] || [])[0];
  // The word being produced is the subject: R/S act on it, E plays the example.
  const audio = useCardAudio({
    word: () => speak(word.hanzi, { wait: true }),
    sentence: sample?.zh ? () => speakSentence(sample.zh, { wait: true }) : null,
    slow: () => speak(word.hanzi, { rate: 0.6, wait: true }),
    slowTarget: 'word',
  });
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 18 }}>
      <DrillHeading label="Recall" color="var(--mn-skill-recall)"
        note="Recall it from memory" />
      <div className="mn-title-2" style={{
        maxWidth: 380, textAlign: 'center',
        display: 'flex', flexWrap: 'wrap', alignItems: 'baseline',
        justifyContent: 'center', columnGap: 10, rowGap: 4,
      }}>
        <span style={{ color: 'var(--mn-text-3)', fontWeight: 400 }}>Say</span>
        <span style={{ color: 'var(--mn-skill-recall)' }}>{word.english}</span>
        <span style={{ color: 'var(--mn-text-3)', fontWeight: 400 }}>in Chinese</span>
      </div>
      {revealed && (
        <div className="mn-enter" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
          <HanziHero
            hanzi={word.hanzi}
            onPlay={audio.playWord}
            speaking={audio.playing === 'word'}
            className={`mn-hanzi-hero mn-hanzi-hero-${Math.min(5, word.hanzi.length)}`}
          />
          <WordMeta word={word} />
          <PinyinLabel hanzi={word.hanzi} pinyin={word.pinyin} />
          {sample && (
            <div style={{ marginTop: 14, padding: '14px 16px', borderRadius: 12,
              background: 'var(--mn-surface-2)', width: '100%', textAlign: 'left' }}>
              <SentenceLine zh={sample.zh} py={sample.py} style={{ marginBottom: 4 }}
                onPlay={audio.playSentence} speaking={audio.playing === 'sentence'} />
              <div className="mn-gloss">{sample.en}</div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// Character-meaning drill: one character, "what does it mean?". For a multi-char
// word the target is its first curated component, and the reveal also shows the
// whole word so the learner connects the part to the compound it builds.
function CharMeaningCard({ word, revealed }) {
  const t = charMeaningTarget(word);
  // The on-screen hero is this card's target CHARACTER (which may be a component
  // of a longer word), so R/S act on t.char — not word.hanzi. There's no example
  // sentence here, so E no-ops. Hook called before the early return to keep hook
  // order stable; the target falls back to the headword when t is absent.
  const audio = useCardAudio({
    word: () => speak(t?.char || word.hanzi, { wait: true }),
    slow: () => speak(t?.char || word.hanzi, { rate: 0.6, wait: true }),
    slowTarget: 'word',
  });
  if (!t) return <RecallCard word={word} revealed={revealed} />; // safety: shouldn't be picked
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 18 }}>
      <DrillHeading label="Character" color="var(--mn-skill-recall)"
        note="What does this character mean?" />
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
        <HanziHero
          hanzi={t.char}
          onPlay={audio.playWord}
          speaking={audio.playing === 'word'}
          className="mn-hanzi-hero mn-hanzi-hero-1"
        />
        {/* Only when the focus character IS the whole word does word.type
            describe it; for a component of a longer word it would mislead. */}
        <WordMeta word={word} showType={word.hanzi.length === 1} />
      </div>
      {revealed && (
        <div className="mn-enter" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
          <div className="mn-title-2" style={{ color: 'var(--mn-skill-recall)' }}>{t.meaning}</div>
          {!t.parts && (
            <PinyinLabel hanzi={t.char} pinyin={word.pinyin} onPlay={() => speak(t.char)} />
          )}
          {t.parts && (
            <div style={{ marginTop: 12, padding: '14px 16px', borderRadius: 12,
              background: 'var(--mn-surface-2)', width: '100%', textAlign: 'center' }}>
              <div className="mn-hanzi" style={{ fontSize: 24 }}>
                {t.parts.map((p, i) => (
                  <span key={i} style={{ color: i === 0 ? 'var(--mn-skill-recall)' : 'var(--mn-text-2)' }}>{p.char}</span>
                ))}
              </div>
              <div className="mn-mono mn-caption" style={{ marginTop: 4 }}>{word.pinyin}</div>
              <div className="mn-gloss" style={{ marginTop: 2 }}>{word.english}</div>
              <div className="mn-caption" style={{ marginTop: 8, color: 'var(--mn-text-3)' }}>
                {t.parts.map(p => `${p.char} ${p.meaning}`).join('  ·  ')}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// Cloze drill: an example sentence with the target word blanked out. The learner
// recalls the missing word from the surrounding context + the English; reveal
// fills the blank and shows the word. Graded on reading.
function ClozeCard({ word, revealed }) {
  const sample = clozeSample(word);
  // The sentence is the subject: E plays it, S slows it (a deliberate audio
  // hint), R plays the isolated answer word. Hook called before the early return
  // to keep hook order stable across renders.
  const audio = useCardAudio({
    word: () => speak(word.hanzi, { wait: true }),
    sentence: sample?.zh ? () => speakSentence(sample.zh, { wait: true }) : null,
    slow: sample?.zh ? () => speakSentence(sample.zh, { rate: 0.6, wait: true }) : null,
    slowTarget: 'sentence',
  });
  if (!sample) return <RecallCard word={word} revealed={revealed} />; // safety: shouldn't be picked
  const idx = sample.zh.indexOf(word.hanzi);
  const before = sample.zh.slice(0, idx);
  const after = sample.zh.slice(idx + word.hanzi.length);
  const blank = '＿'.repeat(Math.max(1, word.hanzi.length));
  const speakingSentence = audio.playing === 'sentence';
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
      <DrillHeading label="Cloze" color="var(--mn-skill-reading)"
        note="Recall the word that fills the blank" />
      {revealed ? (
        // Once revealed the blank is filled, so the line is a real sentence —
        // give it a leading speaker (house rule: speaker before the hanzi).
        <button
          onClick={audio.playSentence}
          aria-label="Play sentence"
          style={{ display: 'inline-flex', alignItems: 'center', background: 'transparent', maxWidth: 480, cursor: 'pointer' }}
        >
          <span className={`mn-hanzi${speakingSentence ? ' mn-speaking' : ''}`} style={{ fontSize: 36, lineHeight: 1.5, textAlign: 'center' }}>
            {before}
            <span style={{ color: 'var(--mn-skill-reading)', fontWeight: 500 }}>{word.hanzi}</span>
            {after}
          </span>
        </button>
      ) : (
        <div className={`mn-hanzi${speakingSentence ? ' mn-speaking' : ''}`} style={{ fontSize: 36, lineHeight: 1.5, textAlign: 'center' }}>
          {before}
          <span style={{ color: 'var(--mn-skill-reading)', fontWeight: 400 }}>{blank}</span>
          {after}
        </div>
      )}
      <div className="mn-gloss" style={{ textAlign: 'center' }}>{sample.en}</div>
      {revealed && (
        <div className="mn-enter" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
          <button onClick={audio.playWord} className={`mn-mono${audio.playing === 'word' ? ' mn-speaking' : ''}`}
            aria-label="Play pronunciation"
            style={{ display: 'inline-flex', alignItems: 'center', color: 'var(--mn-text-2)', fontSize: 18, fontWeight: 500, cursor: 'pointer' }}>
            {word.pinyin}
          </button>
          <div className="mn-title-3">{word.english}</div>
          <div className="mn-mono" style={{ color: 'var(--mn-text-2)', fontSize: 16, fontWeight: 500, marginTop: 4 }}>{sample.py}</div>
        </div>
      )}
    </div>
  );
}

function ListeningCard({ word, revealed }) {
  const { isDesktop } = useViewport();
  const sample = (sentences[word.id] || sentences[word.hanzi] || [])[0];
  // The isolated WORD is this card's subject (not the sentence) — so R and S
  // both act on the word; E plays the example sentence shown in the reveal.
  const audio = useCardAudio({
    word: () => speak(word.hanzi, { wait: true }),
    sentence: sample?.zh ? () => speakSentence(sample.zh, { wait: true }) : null,
    slow: () => speak(word.hanzi, { rate: 0.6, wait: true }),
    slowTarget: 'word',
  });
  const playedRef = useRef(false);
  useEffect(() => {
    if (!playedRef.current) {
      playedRef.current = true;
      const t = setTimeout(() => audio.ref.current.playWord?.(), 220);
      return () => clearTimeout(t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [word.hanzi]);

  // Shrink the audio disc on mobile (esp. once revealed, where the hero hanzi +
  // sentence panel follow it) so the whole card fits without scrolling.
  const disc = isDesktop ? 132 : (revealed ? 88 : 112);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: isDesktop ? 18 : 14 }}>
      <DrillHeading label="Listening" color="var(--mn-skill-listening)"
        note="Listen, then choose what it means" />
      <button
        onClick={audio.playWord}
        aria-label="Play audio"
        className={audio.playing === 'word' ? 'mn-speaking' : undefined}
        style={{
          width: disc, height: disc, borderRadius: '50%',
          background: 'color-mix(in oklab, var(--mn-skill-listening) 14%, transparent)',
          color: 'var(--mn-skill-listening)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          transition: 'transform 160ms ease',
        }}
        onPointerDown={e => { e.currentTarget.style.transform = 'scale(0.96)'; }}
        onPointerUp={e => { e.currentTarget.style.transform = 'scale(1)'; }}
        onPointerLeave={e => { e.currentTarget.style.transform = 'scale(1)'; }}
      >
        <SpeakerGlyph size={isDesktop ? 56 : 44} />
      </button>
      {!revealed ? (
        <>
          <button
            onClick={audio.playSlow}
            className="mn-pill"
            style={{ background: 'color-mix(in oklab, var(--mn-skill-listening) 12%, transparent)',
                     color: 'var(--mn-skill-listening)' }}
          >
            Slow ½×
          </button>
        </>
      ) : (
        <Reveal word={word} sample={sample} listening
          onPlayWord={audio.playWord} speakingWord={audio.playing === 'word'}
          onPlaySentence={audio.playSentence} speakingSentence={audio.playing === 'sentence'} />
      )}
    </div>
  );
}

// Highlight the target hanzi inside a sample sentence so the learner sees
// the word in real context.  Falls back to bold weight if substring not found.
function highlight(zh, target) {
  const i = zh.indexOf(target);
  if (i < 0) return [{ text: zh }];
  return [
    { text: zh.slice(0, i) },
    { text: target, hit: true },
    { text: zh.slice(i + target.length) },
  ];
}

// Sentence-listening drill — hear a whole sentence (no text shown) and grasp it,
// then reveal the sentence with the target word highlighted, its pinyin and
// English. Trains comprehension of connected speech beyond the isolated-word
// listening card → graded on listening. Gated to words that have a sentence.
function SentenceListeningCard({ word, revealed, studiedIds = null }) {
  // Prefer a sentence the learner mostly knows (i+1) among those containing the
  // target word; falls back to today's find-or-first when the index is unloaded
  // or nothing scores higher. Memoized on word.id so the async index can't swap
  // the played sentence out mid-card (the card is key={word.id}).
  const sample = useMemo(() => {
    const byId = sentences[word.id];
    const entries = byId || sentences[word.hanzi] || [];
    const headword = byId ? word.id : word.hanzi;
    return pickComprehensibleSentence(entries, { headword, targetHanzi: word.hanzi, studiedIds, preferContains: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [word.id]);
  const zh = sample?.zh;
  // The whole sentence IS this card's subject, so E and S both act on it; R
  // still plays the isolated headword for a targeted re-listen.
  const audio = useCardAudio({
    word: () => speak(word.hanzi, { wait: true }),
    sentence: zh ? () => speakSentence(zh, { wait: true }) : null,
    slow: zh ? () => speakSentence(zh, { rate: 0.6, wait: true }) : null,
    slowTarget: 'sentence',
  });
  const playedRef = useRef(false);
  useEffect(() => {
    if (!zh || playedRef.current) return;
    playedRef.current = true;
    const t = setTimeout(() => audio.ref.current.playSentence?.(), 220);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zh]);

  if (!sample) return <ListeningCard word={word} revealed={revealed} />; // safety: shouldn't be picked
  const parts = highlight(sample.zh, word.hanzi);
  const speakingSentence = audio.playing === 'sentence';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 18 }}>
      <DrillHeading label="Sentence" color="var(--mn-skill-listening)"
        note="Listen to the whole sentence, then check" />
      <button
        onClick={audio.playSentence}
        aria-label="Play sentence"
        className={speakingSentence ? 'mn-speaking' : undefined}
        style={{
          width: 132, height: 132, borderRadius: '50%',
          background: 'color-mix(in oklab, var(--mn-skill-listening) 14%, transparent)',
          color: 'var(--mn-skill-listening)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          transition: 'transform 160ms ease',
        }}
        onPointerDown={e => { e.currentTarget.style.transform = 'scale(0.96)'; }}
        onPointerUp={e => { e.currentTarget.style.transform = 'scale(1)'; }}
        onPointerLeave={e => { e.currentTarget.style.transform = 'scale(1)'; }}
      >
        <SpeakerGlyph size={56} />
      </button>
      {!revealed ? (
        <button
          onClick={audio.playSlow}
          className="mn-pill"
          style={{ background: 'color-mix(in oklab, var(--mn-skill-listening) 12%, transparent)',
                   color: 'var(--mn-skill-listening)' }}
        >
          Slow ½×
        </button>
      ) : (
        <div className="mn-enter" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, width: '100%' }}>
          <div className={`mn-hanzi${speakingSentence ? ' mn-speaking' : ''}`} style={{ fontSize: 34, lineHeight: 1.5, textAlign: 'center' }}>
            {parts.map((p, i) => p.hit ? (
              <span key={i} style={{
                color: 'var(--mn-skill-listening)',
                background: 'color-mix(in oklab, var(--mn-skill-listening) 12%, transparent)',
                borderRadius: 6, padding: '0 6px',
              }}>{p.text}</span>
            ) : <span key={i}>{p.text}</span>)}
          </div>
          <div className="mn-mono mn-caption" style={{ fontSize: 15 }}>{sample.py}</div>
          <div className="mn-gloss">{sample.en}</div>
          <div className="mn-caption" style={{ marginTop: 4, color: 'var(--mn-text-3)' }}>
            {word.hanzi} · {word.pinyin} · {word.english}
          </div>
        </div>
      )}
    </div>
  );
}

// Listening-discrimination drill — "which word did you hear?". Plays the word's
// audio; the learner picks it from sound-confusable foils (segmental minimal
// pairs — never tone-only twins, which would be unsolvable from isolated audio)
// shown as hanzi only, so the choice is made by ear, not by reading pinyin.
// Self-grading MC with an explicit Continue (the current MC
// convention). Reveals each option's pinyin + meaning after answering so the
// learner sees exactly how the sounds differed → graded on listening.
function ListenChoiceCard({ word, onDone }) {
  const built = useMemo(() => {
    const foils = soundAlikeFoils(word).slice(0, 2);
    if (foils.length < 2) return null;
    const options = [{ word, correct: true }, ...foils.map(f => ({ word: f, correct: false }))]
      .sort(() => Math.random() - 0.5);
    return { options };
  }, [word.id]);

  const { picked, choose, advance } = useGradedAdvance(onDone, built?.options);

  const playedRef = useRef(false);
  useEffect(() => {
    if (!playedRef.current) {
      playedRef.current = true;
      const t = setTimeout(() => speak(word.hanzi), 220);
      return () => clearTimeout(t);
    }
  }, [word.hanzi]);

  if (!built) return <ListeningCard word={word} revealed />; // safety: shouldn't be picked

  const pick = (i) => choose(i, built.options[i].correct);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
      <DrillHeading label="Which word" color="var(--mn-skill-listening)"
        note="Listen, then pick the word you heard" />
      <button
        onClick={() => speak(word.hanzi)}
        aria-label="Play audio"
        style={{
          width: 108, height: 108, borderRadius: '50%',
          background: 'color-mix(in oklab, var(--mn-skill-listening) 14%, transparent)',
          color: 'var(--mn-skill-listening)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          transition: 'transform 160ms ease',
        }}
        onPointerDown={e => { e.currentTarget.style.transform = 'scale(0.96)'; }}
        onPointerUp={e => { e.currentTarget.style.transform = 'scale(1)'; }}
        onPointerLeave={e => { e.currentTarget.style.transform = 'scale(1)'; }}
      >
        <SpeakerGlyph size={44} />
      </button>
      <button
        onClick={() => speak(word.hanzi, { rate: 0.6 })}
        className="mn-pill"
        style={{ background: 'color-mix(in oklab, var(--mn-skill-listening) 12%, transparent)',
                 color: 'var(--mn-skill-listening)' }}
      >
        Slow ½×
      </button>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, width: '100%' }}>
        {built.options.map((opt, i) => {
          const showCorrect = picked != null && opt.correct;
          const showWrong = picked === i && !opt.correct;
          const border = showCorrect ? 'var(--mn-success)' : showWrong ? 'var(--mn-danger)' : 'transparent';
          const bg = showCorrect ? 'color-mix(in oklab, var(--mn-success) 14%, var(--mn-surface-2))'
                   : showWrong ? 'color-mix(in oklab, var(--mn-danger) 14%, var(--mn-surface-2))'
                   : 'var(--mn-surface-2)';
          return (
            <button
              key={opt.word.id}
              onClick={() => pick(i)}
              disabled={picked != null}
              className={optFeedbackClass(showCorrect, showWrong)}
              style={{
                display: 'flex', alignItems: 'center', gap: 12, textAlign: 'left',
                padding: '14px 16px', borderRadius: 14, background: bg,
                border: `2px solid ${border}`, color: 'var(--mn-text)',
                transition: 'border-color 200ms ease, background 200ms ease',
                cursor: picked != null ? 'default' : 'pointer',
              }}
            >
              <span className="mn-hanzi" style={{ fontSize: 30, lineHeight: 1, fontWeight: 400 }}>{opt.word.hanzi}</span>
              {picked != null && (
                <span style={{ minWidth: 0 }}>
                  <span className="mn-mono mn-caption" style={{ display: 'block' }}>{opt.word.pinyin}</span>
                  <span className="mn-caption mn-enter" style={{ display: 'block', color: 'var(--mn-text-3)' }}>
                    {(opt.word.english || '').split(/[,;(]/)[0].trim()}
                  </span>
                </span>
              )}
            </button>
          );
        })}
      </div>
      {picked != null && <ContinueButton onClick={advance} />}
    </div>
  );
}

function ReadingCard({ word, revealed, studiedIds = null }) {
  // Prefer the sentence the learner can most comprehend (i+1); falls back to the
  // first sentence (today's choice) when the index is unloaded or nothing scores
  // higher. Memoized on word.id so the pick is fixed for this card's lifetime —
  // an async index arriving mid-card can't swap the sentence out (the card is
  // key={word.id}, so this instance keeps its already-chosen sentence).
  const sample = useMemo(() => {
    const byId = sentences[word.id];
    const entries = byId || sentences[word.hanzi] || [];
    const headword = byId ? word.id : word.hanzi;
    return pickComprehensibleSentence(entries, { headword, targetHanzi: word.hanzi, studiedIds });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [word.id]);
  // The sentence being read is the subject: E plays it, S slows it. R plays the
  // isolated headword.
  const audio = useCardAudio({
    word: () => speak(word.hanzi, { wait: true }),
    sentence: sample?.zh ? () => speakSentence(sample.zh, { wait: true }) : null,
    slow: sample?.zh ? () => speakSentence(sample.zh, { rate: 0.6, wait: true }) : null,
    slowTarget: 'sentence',
  });
  // No sample fallback handled by mode reassignment, but be defensive
  if (!sample) return <RecallCard word={word} revealed={revealed} />;
  const parts = highlight(sample.zh, word.hanzi);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
      <DrillHeading label="Reading" color="var(--mn-skill-reading)"
        note="Work out the highlighted word in the sentence" />
      <button
        onClick={audio.playSentence}
        aria-label="Play sentence"
        style={{ display: 'inline-flex', alignItems: 'center',
          background: 'transparent', maxWidth: 480, padding: '8px 0', cursor: 'pointer' }}
      >
        <span className={`mn-hanzi${audio.playing === 'sentence' ? ' mn-speaking' : ''}`} style={{ fontSize: 34, lineHeight: 1.5, fontWeight: 400, textAlign: 'center' }}>
          {parts.map((p, i) => p.hit ? (
            <span
              key={i}
              style={{
                color: 'var(--mn-skill-reading)',
                background: 'color-mix(in oklab, var(--mn-skill-reading) 12%, transparent)',
                borderRadius: 6, padding: '0 6px',
              }}
            >{p.text}</span>
          ) : <span key={i}>{p.text}</span>)}
        </span>
      </button>
      {!revealed ? null : (
        <div className="mn-enter" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, marginTop: 6 }}>
          <button
            onClick={audio.playWord}
            aria-label="Play pronunciation"
            style={{ display: 'inline-flex', alignItems: 'center',
              color: 'var(--mn-text-2)', fontSize: 18, fontWeight: 500, cursor: 'pointer' }}
            className={`mn-mono${audio.playing === 'word' ? ' mn-speaking' : ''}`}
          >
            {word.pinyin}
          </button>
          <div className="mn-title-2">{word.english}</div>
          <div className="mn-mono mn-caption" style={{ fontSize: 15, marginTop: 12 }}>{sample.py}</div>
          <div className="mn-gloss">{sample.en}</div>
        </div>
      )}
    </div>
  );
}

// Once a self-grading drill is answered, Enter/Space advances on desktop —
// mirroring a tap on Continue. Held in a ref so the listener always calls the
// latest advance() without re-subscribing on every render.
function useAdvanceOnKey(active, advance) {
  const ref = useRef(advance);
  useEffect(() => { ref.current = advance; });
  useEffect(() => {
    if (!active) return;
    const onKey = (e) => {
      if (e.repeat) return; // one action per physical tap — ignore key auto-repeat
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); ref.current(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active]);
}

// A short, feature-detected haptic tap fired the instant a graded MC option is
// locked in — the physical half of the answer-feedback beat (the visual half is
// the .mn-opt-* pop/sink in tokens.css). Silently no-ops where vibration is
// unsupported (desktop, iOS Safari). ~12ms: a single confident tick, not a buzz.
// No settings gate exists yet for haptics; a brief tap is unobtrusive enough to
// run always-on. Purely presentational — never affects grading or advance.
function hapticTap() {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(12);
    }
  } catch { /* vibrate can throw in some embedded webviews — ignore */ }
}

// The shared motion class for a graded MC option tile. Every MC drill computes
// showCorrect / showWrong the same way (post-answer: the correct option, or the
// wrong one the learner picked); this maps those booleans to the single shared
// feedback treatment so the pop/sink/check-badge lands ONCE (tokens.css) rather
// than being forked per drill. The colour swap stays in each tile's inline
// style; this only adds the physical beat. `.mn-opt` is always on so the badge
// has a positioning context.
function optFeedbackClass(showCorrect, showWrong) {
  return 'mn-opt' + (showCorrect ? ' mn-opt-correct' : showWrong ? ' mn-opt-wrong' : '');
}

// Shared answer pacing for the self-grading multiple-choice drills. The learner
// taps an option; the answer reveals immediately and STAYS up until they tap
// Continue (or press Enter/Space on desktop). This replaces the old fixed
// auto-advance timer, which moved on before slower readers could read the
// revealed English/answer. `picked` is the chosen option (index or key; null =
// unanswered), `choose` locks it in with its correctness, `advance` reports it.
function useGradedAdvance(onDone, options) {
  const [picked, setPicked] = useState(null);
  const resultRef = useRef(false);
  const choose = (id, correct) => {
    if (picked != null) return;
    setPicked(id);
    resultRef.current = !!correct;
    hapticTap();
  };
  const advance = () => onDone(resultRef.current);
  useAdvanceOnKey(picked != null, advance);

  // Number-key option selection: while the card is unanswered, pressing 1–9
  // picks the Nth option in display order — exactly like tapping that button.
  // This lets every multiple-choice drill be answered without leaving the
  // keyboard. `options` is the card's display-order list; an entry may carry an
  // explicit `id` (else its index is used) and a truthy `correct` flag. Read
  // through refs so the single window listener always sees the latest options
  // and answered-state without re-subscribing each render.
  const optsRef = useRef(options); optsRef.current = options;
  const pickedRef = useRef(picked); pickedRef.current = picked;
  useEffect(() => {
    const onKey = (e) => {
      if (e.repeat) return; // one action per physical tap — ignore key auto-repeat
      if (pickedRef.current != null) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      const opts = optsRef.current;
      if (!opts || !opts.length) return;
      if (e.key < '1' || e.key > '9') return;
      const i = e.key.charCodeAt(0) - 49; // '1' → 0
      if (i >= opts.length) return;
      e.preventDefault();
      const opt = opts[i];
      const id = opt.id != null ? opt.id : i;
      pickedRef.current = id; // guard against key-mash before the re-render lands
      setPicked(id);
      resultRef.current = !!opt.correct;
      hapticTap();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return { picked, choose, advance };
}

// Keyboard control for the tile-assembly drills (Build-the-word, Dictation):
// press 1–9 to drop the matching rack tile into the next slot, Backspace to pop
// the last placed tile. So they're solvable without touching the rack. Returns
// a ref the card fills each render (after its early return, where the tile data
// exists) with the latest { active, tileCount, place, popLast }.
function useTileKeys() {
  const ref = useRef(null);
  useEffect(() => {
    const onKey = (e) => {
      if (e.repeat) return; // one action per physical tap — ignore key auto-repeat
      const s = ref.current;
      if (!s || !s.active) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      if (e.key === 'Backspace') { e.preventDefault(); s.popLast(); return; }
      if (e.key < '1' || e.key > '9') return;
      const n = e.key.charCodeAt(0) - 49; // '1' → 0
      if (n >= s.tileCount) return;
      e.preventDefault();
      s.place(n);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  return ref;
}

// A card hands its own audio to the runner's four desktop keys — Q (word),
// W (slow word), E (example sentence), R (slow sentence) — AND gets back the
// transient "now playing" highlight. The keys are deconflated: Q/W act on the
// headword, E/R act on the card's example (E/R no-op when there is none). The
// card registers Slow for its primary subject (`slowTarget`); the runner
// synthesises the other subject's slow at 0.6×.
//
// Each play uses wait:true, so the promise resolves on playback END *and* on
// interruption (a new speak/stopSpeaking pauses the audio, which the
// wait-listener catches). That's what makes the `.mn-speaking` flag honest: it
// clears on finish, when another play interrupts it, and on unmount.
//
// Cards pass the concrete plays they support (omit `sentence` and E no-ops) and
// read back `playing` ('word' | 'sentence' | null) to class the matching line.
// The play* helpers are the same actions wired for on-screen taps so a click
// lights the line up exactly like the key. `ref` exposes the latest helpers for
// auto-play effects that must not re-subscribe on every render.
const CardReplayContext = createContext(null);
function useCardAudio({ word, sentence, slow, slowTarget = 'word' } = {}) {
  const ctxRef = useContext(CardReplayContext);
  const [playing, setPlaying] = useState(null); // 'word' | 'sentence' | null
  // A monotonic token guards against a stale finally() clearing a highlight that
  // a newer play already re-lit; bumping it on unmount also invalidates any
  // in-flight play so it can't setState on a gone card.
  const seq = useRef(0);
  useEffect(() => () => { seq.current += 1; }, []);

  const play = (target, fn) => {
    if (!fn) return;
    const my = (seq.current += 1);
    setPlaying(target);
    Promise.resolve(fn()).catch(() => {}).finally(() => {
      if (seq.current === my) setPlaying(null);
    });
  };
  const playWord = word ? () => play('word', word) : undefined;
  const playSentence = sentence ? () => play('sentence', sentence) : undefined;
  const playSlow = slow ? () => play(slowTarget, slow) : undefined;

  // Register the actions behind the runner's Q / W / E / R keys AND keep the
  // latest helpers in a ref for auto-play effects (guarded by their own
  // playedRef) to reach without an unstable dep. No dep array: re-register every
  // render so the captured word/sentence stay current; clear on unmount so a
  // word-only card after a sentence card can't inherit a stale example.
  const ref = useRef({});
  useEffect(() => {
    ref.current = { playWord, playSentence, playSlow };
    // slowTarget rides along so the runner's S / ⇧S split knows which subject this
    // card's registered Slow already covers (the OTHER subject it synthesises).
    if (ctxRef) ctxRef.current = { word: playWord || null, sentence: playSentence || null, slow: playSlow || null, slowTarget };
    return () => { if (ctxRef) ctxRef.current = null; };
  });

  return { playing, playWord, playSentence, playSlow, ref };
}

// The explicit "next card" control for self-grading drills. Sits below the
// revealed answer so the learner advances at their own pace.
function ContinueButton({ onClick }) {
  return (
    <button className="mn-cta mn-enter" onClick={onClick} style={{ marginTop: 4 }}>
      Continue
    </button>
  );
}

// Phonetics card — a true tone-DISCRIMINATION test. The two options are the real
// word and its one deterministic tone-foil (a non-word, e.g. àiqíng → àiqīng).
// ONE of them is played at random; the learner must pick which they HEARD — so
// they can't reason it out, they have to hear the tone. The real option always
// shows the real word (hanzi + pinyin); the foil shows its pinyin.
//
// The foil needs a pre-baked recording (scripts/generate-phonetics-audio.mjs). If
// it isn't baked yet, the card gracefully degrades to the older "pick the correct
// tones" mode (play the real word, pick its pinyin from text) — never broken.
// `onDone(correct)` advances; the parent maps correct→"good", wrong→"again".
function PhoneticsCard({ word, onDone }) {
  // Deterministic foil (seeded by word id) so it always matches the baked file.
  const pair = useMemo(() => makeMultiTonePairSeeded(word.pinyin, word.id), [word.id]);

  // Resolve mode + which option is the target, once per mount. `hearing` needs
  // the foil recording; without it we fall back to `reading` (target = real).
  const [plan, setPlan] = useState(null); // { mode, targetKey, order:[key,key] }
  useEffect(() => {
    if (!pair) return undefined;
    let cancelled = false;
    (async () => {
      const foilBaked = await hasPhoneticsFoil(pair.wrong);
      if (cancelled) return;
      const order = Math.random() < 0.5 ? ['real', 'foil'] : ['foil', 'real'];
      const mode = foilBaked ? 'hearing' : 'reading';
      // Hearing: play EITHER option at random. Reading (no foil audio): the real
      // word is the only thing we can voice, so it's always the target.
      const targetKey = mode === 'hearing' ? (Math.random() < 0.5 ? 'real' : 'foil') : 'real';
      setPlan({ mode, targetKey, order });
    })();
    return () => { cancelled = true; };
  }, [pair]);

  const playKey = useCallback((key) => {
    if (key === 'foil') speakPhoneticsFoil(pair.wrong);
    else speak(word.hanzi);
  }, [pair, word.hanzi]);
  // Slow (0.6×) replay of whichever target was voiced — mirrors playKey.
  const playKeySlow = useCallback((key) => {
    if (key === 'foil') speakPhoneticsFoil(pair.wrong, { rate: 0.6, wait: true });
    else speak(word.hanzi, { rate: 0.6, wait: true });
  }, [pair, word.hanzi]);

  // Hand the runner's Q / W keys a bespoke replay so "hear it again" re-plays the
  // EXACT target this card voiced (which may be the tone-foil, not the real word).
  // Without this, the runner's default Q/W fallback is speak(word.hanzi) — it would
  // play the real word even on a foil trial, contradicting what the learner heard.
  // Registered unconditionally (hooks rule); null until the plan resolves, during
  // which the auto-play hasn't fired yet so the brief fallback is harmless.
  useCardAudio({
    word: plan ? () => playKey(plan.targetKey) : undefined,
    slow: plan ? () => playKeySlow(plan.targetKey) : undefined,
    slowTarget: 'word',
  });

  // Auto-play the target once the plan resolves.
  const playedRef = useRef(false);
  useEffect(() => {
    if (!plan || playedRef.current) return undefined;
    playedRef.current = true;
    const t = setTimeout(() => playKey(plan.targetKey), 220);
    return () => clearTimeout(t);
  }, [plan, playKey]);

  const options = plan ? plan.order.map(key => ({ id: key, correct: key === plan.targetKey })) : [];
  const { picked, choose, advance } = useGradedAdvance(onDone, options);

  if (!pair) return null; // pool filtering guarantees a pair exists
  if (!plan) return <div style={{ minHeight: 260 }} aria-busy="true" />; // brief resolve

  const pick = (key) => choose(key, key === plan.targetKey);
  const note = plan.mode === 'hearing'
    ? 'You heard one of these — tap the one you heard'
    : 'Listen, then pick the tones you heard';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 18 }}>
      <DrillHeading label="Phonetics" color="var(--mn-skill-phonetics)" note={note} />
      <button
        onClick={() => playKey(plan.targetKey)}
        aria-label="Replay what you heard"
        style={{
          width: 108, height: 108, borderRadius: '50%',
          background: 'color-mix(in oklab, var(--mn-skill-phonetics) 14%, transparent)',
          color: 'var(--mn-skill-phonetics)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          transition: 'transform 160ms ease',
        }}
        onPointerDown={e => { e.currentTarget.style.transform = 'scale(0.96)'; }}
        onPointerUp={e => { e.currentTarget.style.transform = 'scale(1)'; }}
        onPointerLeave={e => { e.currentTarget.style.transform = 'scale(1)'; }}
      >
        <SpeakerGlyph size={44} />
      </button>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, width: '100%' }}>
        {plan.order.map((key, i) => {
          const isReal = key === 'real';
          const isTarget = key === plan.targetKey;
          // The option that actually PLAYED is the correct answer.
          const showCorrect = picked && isTarget;
          const showWrong = picked === key && !isTarget;
          const border = showCorrect ? 'var(--mn-success)' : showWrong ? 'var(--mn-danger)' : 'transparent';
          const bg = showCorrect ? 'color-mix(in oklab, var(--mn-success) 14%, var(--mn-surface-2))'
            : showWrong ? 'color-mix(in oklab, var(--mn-danger) 14%, var(--mn-surface-2))'
              : 'var(--mn-surface-2)';
          return (
            <button
              key={key}
              onClick={() => (picked ? playKey(key) : pick(key))}
              className={optFeedbackClass(showCorrect, showWrong)}
              style={{
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10,
                padding: '16px', borderRadius: 14, background: bg,
                border: `2px solid ${border}`, color: 'var(--mn-text)',
                transition: 'border-color 200ms ease, background 200ms ease',
                cursor: 'pointer',
              }}
            >
              <span className="mn-mono mn-caption" style={{ minWidth: 14, color: 'var(--mn-text-3)' }}>{i + 1}</span>
              {/* ONLY pinyin — never the hanzi. The whole point is that the learner
                  can't tell which option is the real word: they must decide purely
                  by the tones they heard. The hanzi (and meaning) are revealed only
                  in the debrief AFTER answering. */}
              <span className="mn-mono" style={{ fontSize: 22, fontWeight: 600 }}>{isReal ? pair.correct : pair.wrong}</span>
              {/* Once answered, tapping an option replays its own recording so a
                  wrong pick becomes an A/B learning moment (no icon — the tile
                  itself is the tap target). */}
            </button>
          );
        })}
      </div>
      {picked && (
        <div className="mn-enter mn-body" style={{ marginTop: 4, color: 'var(--mn-text-2)', textAlign: 'center' }}>
          {word.hanzi} · {word.pinyin} · {word.english}
        </div>
      )}
      {picked && <ContinueButton onClick={advance} />}
    </div>
  );
}

// Antonym drill — "which is the opposite?" Self-grading multiple choice, same
// interaction model as PhoneticsCard. Graded on the reading skill (an opposite
// is a meaning relationship surfaced through reading), matching the live app.
function AntonymCard({ word, onDone }) {
  const built = useMemo(() => {
    const answers = antonymsFor(word);
    if (!answers.length) return null;
    const correct = answers[0];
    const correctIds = new Set(answers.map(a => a.id)); // any linked opposite grades correct
    // Distractors: prefer same word-type, never the answer/word itself or any of
    // its own opposites, so no option is also "correct".
    const exclude = new Set([word.id, ...answers.map(a => a.id)]);
    // Prefer one look-alike foil (the learner's own confused pair, else a curated
    // confusable) so a wrong option doubles as passive look-alike training. Capped
    // at one — the other slot stays a plain random distractor so difficulty holds.
    const confusable = confusableVocabDistractor(word, exclude);
    if (confusable) exclude.add(confusable.id);
    const need = confusable ? 1 : 2;
    const sameType = vocab.filter(v => !exclude.has(v.id) && v.type && v.type === word.type);
    const pool = (sameType.length >= 2 ? sameType : vocab.filter(v => !exclude.has(v.id)));
    const filler = [...pool].sort(() => Math.random() - 0.5).slice(0, need);
    const distractors = confusable ? [confusable, ...filler] : filler;
    const options = [correct, ...distractors]
      .map(o => ({ word: o, correct: correctIds.has(o.id) }))
      .sort(() => Math.random() - 0.5);
    return { correct, options };
  }, [word.id]);

  const { picked, choose, advance } = useGradedAdvance(onDone, built?.options);

  if (!built) return <RecallCard word={word} revealed />;

  const pick = (i) => choose(i, built.options[i].correct);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
      <DrillHeading label="Opposite" color="var(--mn-skill-reading)"
        note="Pick the word that means the opposite" />
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
        {/* Standard hero ladder — the focus word must read at the same scale
            as in every other drill (a bespoke 64px here looked shrunken). */}
        <HanziHero
          hanzi={word.hanzi}
          onPlay={() => speak(word.hanzi)}
          className={`mn-hanzi-hero mn-hanzi-hero-${Math.min(5, word.hanzi.length)}`}
        />
        <WordMeta word={word} />
      </div>
      <PinyinLabel hanzi={word.hanzi} pinyin={word.pinyin} fontSize={16} />
      <div className="mn-gloss">{word.english}</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, width: '100%' }}>
        {built.options.map((opt, i) => {
          const showCorrect = picked != null && opt.correct;
          const showWrong = picked === i && !opt.correct;
          const border = showCorrect ? 'var(--mn-success)' : showWrong ? 'var(--mn-danger)' : 'transparent';
          const bg = showCorrect ? 'color-mix(in oklab, var(--mn-success) 14%, var(--mn-surface-2))'
                   : showWrong ? 'color-mix(in oklab, var(--mn-danger) 14%, var(--mn-surface-2))'
                   : 'var(--mn-surface-2)';
          return (
            <button
              key={opt.word.id}
              onClick={() => pick(i)}
              disabled={picked != null}
              className={optFeedbackClass(showCorrect, showWrong)}
              style={{
                display: 'flex', alignItems: 'center', gap: 10, textAlign: 'left',
                padding: '14px 16px', borderRadius: 14, background: bg,
                border: `2px solid ${border}`, color: 'var(--mn-text)',
                transition: 'border-color 200ms ease, background 200ms ease',
                cursor: picked != null ? 'default' : 'pointer',
              }}
            >
              <span className="mn-hanzi" style={{ fontSize: 26, lineHeight: 1, fontWeight: 400 }}>{opt.word.hanzi}</span>
              <span style={{ minWidth: 0 }}>
                <span className="mn-mono mn-caption" style={{ display: 'block' }}>{opt.word.pinyin}</span>
                {picked != null && (
                  <span className="mn-caption mn-enter" style={{ display: 'block' }}>{opt.word.english}</span>
                )}
              </span>
            </button>
          );
        })}
      </div>
      {picked != null && <ContinueButton onClick={advance} />}
    </div>
  );
}

// Synonym drill — "which means the same?" Same self-grading MC model as the
// antonym card. The pairs are same-meaning variant forms (short/long, e.g.
// 记 ↔ 记得), so the correct option almost always shares a character with the
// focus word. That overlap would give the answer away for free — so when it
// holds, we require the distractors to also share a character, hiding the tell.
// Graded on the reading skill, like the antonym drill.
function SynonymCard({ word, onDone }) {
  const built = useMemo(() => {
    const answers = synonymsFor(word);
    if (!answers.length) return null;
    const correct = answers[0];
    const correctIds = new Set(answers.map(a => a.id)); // any linked synonym grades correct
    // Distractors must not be the word, the answer, or any other synonym of it.
    const exclude = new Set([word.id, ...answers.map(a => a.id)]);
    // Also bar any entry written identically to the word or answer — multi-meaning
    // characters (e.g. 分 "minute" vs 分 "to divide") would otherwise surface a
    // decoy that looks/sounds exactly like the prompt or the right answer.
    const excludeHanzi = new Set([word.hanzi, ...answers.map(a => a.hanzi)]);
    const wordChars = new Set([...word.hanzi]);
    const sharesChar = (v) => [...v.hanzi].some(c => wordChars.has(c));
    // Only enforce the overlap when the correct answer itself overlaps — that's
    // the case where "shares a hanzi" leaks the answer (short/long variants).
    const answerShares = sharesChar(correct);

    const eligible = vocab.filter(v => !exclude.has(v.id) && !excludeHanzi.has(v.hanzi));
    const sameType = (list) => list.filter(v => v.type && v.type === word.type);
    // First candidate pool with at least 2 options; broadest list as final fallback.
    const firstUsable = (...lists) => lists.find(l => l.length >= 2) || lists[lists.length - 1];

    const pool = answerShares
      // Prefer overlapping + same-type, then any overlapping, then same-type, then anything.
      ? firstUsable(sameType(eligible).filter(sharesChar), eligible.filter(sharesChar), sameType(eligible), eligible)
      : firstUsable(sameType(eligible), eligible);

    // One look-alike foil (personal confusion first, else curated) for passive
    // look-alike training — but only when the answer doesn't itself overlap the
    // prompt. In the overlap case the distractors must share a character to hide
    // the tell, and a confusable foil usually won't, so we skip it there to keep
    // the answer hidden. Excludes anything written like the prompt/answer too.
    let confusable = null;
    if (!answerShares) {
      confusable = confusableVocabDistractor(word, exclude);
      // excludeHanzi guards identical-glyph decoys (multi-meaning words written the
      // same as the prompt/answer); confusableVocabDistractor skips foils written
      // like the word/answer too, but enforce the explicit excludeHanzi set as well.
      if (confusable && excludeHanzi.has(confusable.hanzi)) confusable = null;
    }
    const need = confusable ? 1 : 2;
    const filler = [...pool].filter(v => !confusable || v.id !== confusable.id)
      .sort(() => Math.random() - 0.5).slice(0, need);
    const distractors = confusable ? [confusable, ...filler] : filler;
    const options = [correct, ...distractors]
      .map(o => ({ word: o, correct: correctIds.has(o.id) }))
      .sort(() => Math.random() - 0.5);
    return { correct, options };
  }, [word.id]);

  const { picked, choose, advance } = useGradedAdvance(onDone, built?.options);

  if (!built) return <RecallCard word={word} revealed />;

  const pick = (i) => choose(i, built.options[i].correct);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
      <DrillHeading label="Same meaning" color="var(--mn-skill-reading)"
        note="Pick the word that means the same" />
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
        {/* Standard hero ladder — the focus word must read at the same scale
            as in every other drill (a bespoke 64px here looked shrunken). */}
        <HanziHero
          hanzi={word.hanzi}
          onPlay={() => speak(word.hanzi)}
          className={`mn-hanzi-hero mn-hanzi-hero-${Math.min(5, word.hanzi.length)}`}
        />
        <WordMeta word={word} />
      </div>
      <PinyinLabel hanzi={word.hanzi} pinyin={word.pinyin} fontSize={16} />
      <div className="mn-gloss">{word.english}</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, width: '100%' }}>
        {built.options.map((opt, i) => {
          const showCorrect = picked != null && opt.correct;
          const showWrong = picked === i && !opt.correct;
          const border = showCorrect ? 'var(--mn-success)' : showWrong ? 'var(--mn-danger)' : 'transparent';
          const bg = showCorrect ? 'color-mix(in oklab, var(--mn-success) 14%, var(--mn-surface-2))'
                   : showWrong ? 'color-mix(in oklab, var(--mn-danger) 14%, var(--mn-surface-2))'
                   : 'var(--mn-surface-2)';
          return (
            <button
              key={opt.word.id}
              onClick={() => pick(i)}
              disabled={picked != null}
              className={optFeedbackClass(showCorrect, showWrong)}
              style={{
                display: 'flex', alignItems: 'center', gap: 10, textAlign: 'left',
                padding: '14px 16px', borderRadius: 14, background: bg,
                border: `2px solid ${border}`, color: 'var(--mn-text)',
                transition: 'border-color 200ms ease, background 200ms ease',
                cursor: picked != null ? 'default' : 'pointer',
              }}
            >
              <span className="mn-hanzi" style={{ fontSize: 26, lineHeight: 1, fontWeight: 400 }}>{opt.word.hanzi}</span>
              <span style={{ minWidth: 0 }}>
                <span className="mn-mono mn-caption" style={{ display: 'block' }}>{opt.word.pinyin}</span>
                {picked != null && (
                  <span className="mn-caption mn-enter" style={{ display: 'block' }}>{opt.word.english}</span>
                )}
              </span>
            </button>
          );
        })}
      </div>
      {picked != null && <ContinueButton onClick={advance} />}
    </div>
  );
}

// True when the OS asks for reduced motion — animations must snap to their
// final state rather than run. Read live (not memoised) so it's correct even if
// the setting changes between sessions.
function prefersReducedMotion() {
  try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; }
  catch { return false; }
}

// Two-phase card transition. On advance the outgoing card first fades OUT
// (`mn-card-leave`, ~90 ms, made inert) and only THEN does the incoming card
// mount and fade IN (`mn-card-swap`). Without this the card body is replaced in a
// single React commit, so the hanzi visibly "rewrites" in place the instant you
// advance — the abruptness Álvaro flagged.
//
// The lag is PURELY VISUAL. The parent still bumps `idx` synchronously on every
// advance, so grading, SRS writes, markSeen and audio all fire immediately; only
// the rendered card body trails the real index by the ~90 ms exit beat.
//
// Correctness guarantees:
//  • Fast advance (Space/Enter spam) collapses straight to the LATEST card — a
//    single bounded timer, restarted on each index change, always commits
//    `latestRef`, so no stale intermediate cards are ever mounted and no timer
//    leaks (cleared on every change and on unmount).
//  • A reveal WITHIN a card re-renders with the same `swapKey`, so it never
//    triggers the exit/enter cycle — the front→back flip is untouched.
//  • The outgoing card is `pointer-events:none` while leaving, so a stray tap
//    can't hit its now-stale buttons.
//  • Under reduced motion the exit phase is skipped entirely (immediate swap, no
//    timers); the CSS keyframes are also neutralised by the media query.
function CardSwap({ swapKey, className = '', style, children }) {
  const reduced = prefersReducedMotion();
  const [renderKey, setRenderKey] = useState(swapKey);
  const [leaving, setLeaving] = useState(false);
  const shownRef = useRef(children);                       // node currently committed for renderKey
  const latestRef = useRef({ key: swapKey, node: children });
  const timer = useRef(null);

  latestRef.current = { key: swapKey, node: children };
  // While the shown card is the current one and settled, keep its node fresh so a
  // later exit captures the up-to-date (e.g. just-revealed) card, not a stale one.
  if (!leaving && renderKey === swapKey) shownRef.current = children;

  useEffect(() => {
    if (swapKey === renderKey) return;                     // reveal / same-card re-render → no transition
    if (reduced) { setRenderKey(swapKey); setLeaving(false); return; }
    setLeaving(true);                                       // fade the outgoing card out first
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      setRenderKey(latestRef.current.key);                 // then mount the LATEST card (skip spammed middles)
      setLeaving(false);
    }, 90);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [swapKey]);

  useEffect(() => () => clearTimeout(timer.current), []);

  const node = (!leaving && renderKey === swapKey) ? children : shownRef.current;
  const anim = leaving ? 'mn-card-leave' : 'mn-card-swap';
  return (
    <div
      key={renderKey}
      className={`${className} ${anim}`.trim()}
      style={leaving ? { ...style, pointerEvents: 'none' } : style}
    >
      {node}
    </div>
  );
}

// Count a number up from 0 → `target` over `duration` with an ease-out curve.
// Snaps straight to `target` when the user prefers reduced motion (no ticking).
// Returns the current integer value to render.
function useCountUp(target, duration = 700) {
  const [val, setVal] = useState(() => (prefersReducedMotion() ? target : 0));
  useEffect(() => {
    if (prefersReducedMotion() || target === 0) { setVal(target); return; }
    let raf, start;
    const ease = (t) => 1 - Math.pow(1 - t, 3); // cubic ease-out
    const tick = (now) => {
      if (start == null) start = now;
      const p = Math.min(1, (now - start) / duration);
      setVal(Math.round(ease(p) * target));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, duration]);
  return val;
}

// The sealed-ring checkmark — a ring that draws closed, then the tick strokes
// in. The ring carries the daily-tier accent (via inline stroke colour) so the
// completion mark and the rank line below share one colour story. Reuses the
// mn-ring-complete glow/seal vocabulary from the Home hero.
function ResultSeal({ color }) {
  const R = 34;
  const CIRC = 2 * Math.PI * R; // ring dash length
  const CHECK = 40;             // check path dash length (approx)
  return (
    <svg width="88" height="88" viewBox="0 0 88 88" role="img" aria-label="Session complete"
      style={{ display: 'block', margin: '0 auto 18px' }}>
      {/* faint full track so the ring reads as a closed band once sealed */}
      <circle cx="44" cy="44" r={R} fill="none" strokeWidth="4"
        stroke="color-mix(in oklab, var(--mn-text) 8%, transparent)" />
      {/* the sealing ring */}
      <circle className="mn-result-ring" cx="44" cy="44" r={R} fill="none"
        stroke={color} strokeWidth="4" strokeLinecap="round"
        transform="rotate(-90 44 44)"
        style={{ strokeDasharray: CIRC, '--mn-ring-len': CIRC,
          filter: `drop-shadow(0 0 6px color-mix(in oklab, ${color} 45%, transparent))` }} />
      {/* the checkmark */}
      <path className="mn-result-check" d="M30 45 L40 55 L59 33" fill="none"
        stroke={color} strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round"
        style={{ strokeDasharray: CHECK, '--mn-check-len': CHECK }} />
    </svg>
  );
}

function Results({ stats, onExit, onAgain }) {
  const total = stats.recall + stats.reading + stats.listening + (stats.phonetics || 0) + (stats.writing || 0) + (stats.production || 0);
  const correct = stats.correct;
  const pct = Math.round((correct / Math.max(1, total)) * 100);
  const pctShown = useCountUp(pct, 700);

  // Live daily rank at session end (same data the Home hero uses). Read fresh
  // from the day counter so the "N words to <tier>" line reflects work just done.
  const rank = useMemo(() => {
    const daily = getDailyWordProgress();
    const goal = getDailyGoal();
    return getDailyTier(daily.count || 0, goal > 0 ? goal : 20);
    // Compute once on mount — the session is over, the count won't change here.
  }, []);

  const bySkill = [
    { label: 'Recall',    n: stats.recall,    color: 'var(--mn-skill-recall)' },
    { label: 'Reading',   n: stats.reading,   color: 'var(--mn-skill-reading)' },
    { label: 'Listening', n: stats.listening, color: 'var(--mn-skill-listening)' },
    { label: 'Phonetics', n: stats.phonetics || 0, color: 'var(--mn-skill-phonetics)' },
    { label: 'Writing',    n: stats.writing    || 0, color: 'var(--mn-skill-writing)' },
    { label: 'Production', n: stats.production || 0, color: 'var(--mn-skill-production)' },
  ].filter(b => b.n > 0);

  // The accent for the seal + rank chip: today's tier colour, or the entry
  // rank's when nothing's ranked yet, so the mark is never a dead grey.
  const accent = rank.current ? rank.current.color : FIRST_TIER.color;

  return (
    <div className="mn-enter" style={{ padding: 32, textAlign: 'center', minHeight: '80vh',
      display: 'flex', flexDirection: 'column', justifyContent: 'center', maxWidth: 480, margin: '0 auto' }}>
      <ResultSeal color={accent} />

      <div className="mn-display mn-result-in" style={{ marginBottom: 6, '--mn-stagger': '360ms' }}>Nice session</div>
      <div className="mn-body mn-result-in" style={{ color: 'var(--mn-text-2)', marginBottom: 24, '--mn-stagger': '440ms' }}>
        {correct}/{total} cards right the first time · <span className="mn-mono">{pctShown}%</span>
      </div>

      {/* Daily rank tie-in — mirrors the Home hero's ladder so finishing a
          session lands on the same "how's my day going" story. */}
      <div className="mn-card-lg mn-result-in" style={{ padding: 16, marginBottom: 14,
        display: 'flex', alignItems: 'center', gap: 14, textAlign: 'left', '--mn-stagger': '520ms' }}>
        <TierEmblem id={rank.current ? rank.current.id : FIRST_TIER.id} size={40} active />
        <div style={{ flex: 1, minWidth: 0 }}>
          {rank.current ? (
            <>
              <div className="mn-body" style={{ fontWeight: 600 }}>
                {rank.current.hanzi} {rank.current.en}
                <span className="mn-caption" style={{ marginLeft: 6, color: 'var(--mn-text-2)' }}>· today's rank</span>
              </div>
              <div className="mn-caption" style={{ fontSize: 12, color: 'var(--mn-text-2)', marginTop: 2 }}>
                {rank.atApex
                  ? 'Apex reached — the dragon is yours today'
                  : <>{rank.toNext} more {rank.toNext === 1 ? 'word' : 'words'} to {rank.next.hanzi} {rank.next.en}</>}
              </div>
            </>
          ) : (
            <div className="mn-caption" style={{ fontSize: 12, color: 'var(--mn-text-2)' }}>
              Keep going to earn today's first rank, {FIRST_TIER.hanzi} {FIRST_TIER.en}
            </div>
          )}
        </div>
      </div>

      {bySkill.length > 0 && (
        <div className="mn-card-lg mn-result-in" style={{ padding: 20, marginBottom: 18, '--mn-stagger': '600ms' }}>
          <div className="mn-eyebrow">Cards by skill</div>
          <div className="mn-caption" style={{ fontSize: 12, color: 'var(--mn-text-2)', marginTop: 4 }}>
            How many cards you answered in each skill this session.
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-around', marginTop: 14, flexWrap: 'wrap', gap: 12 }}>
            {bySkill.map((b, i) => (
              <div key={b.label} className="mn-result-in" style={{ textAlign: 'center', '--mn-stagger': `${680 + i * 70}ms` }}>
                <div className="mn-mono" style={{ fontSize: 24, fontWeight: 700, color: b.color }}>{b.n}</div>
                <div className="mn-caption" style={{ fontSize: 12 }}>{b.label}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {onAgain ? (
        <div className="mn-result-in" style={{ '--mn-stagger': '760ms', display: 'flex', flexDirection: 'column', gap: 10 }}>
          {/* Primary + autofocused: Space/Enter land here, so pressing either on
              this screen starts a fresh round rather than scrolling (there's
              nothing to scroll) or doing nothing. */}
          <button className="mn-cta" autoFocus onClick={onAgain}>Study again</button>
          <button className="mn-cta mn-cta-tonal" onClick={onExit}>Done</button>
        </div>
      ) : (
        <button className="mn-cta mn-result-in" style={{ '--mn-stagger': '760ms' }} onClick={onExit}>Done</button>
      )}
    </div>
  );
}

// Measure-word drill — "which measure word does this noun take?" Self-grading
// multiple choice (same model as the antonym/synonym cards). The options are
// classifiers from MW_DEFS; the correct one(s) come from the noun's NOUN_MW
// entry. Graded on recall (knowing a noun's classifier is lexical knowledge).
function MeasureWordCard({ word, onDone }) {
  const built = useMemo(() => {
    const keys = measureWordKeys(word);
    if (!keys.length) return null;
    const correctKeys = new Set(keys);
    const pool = Object.keys(MW_DEFS).filter(k => !correctKeys.has(k));
    const distractors = [...pool].sort(() => Math.random() - 0.5).slice(0, 3);
    const options = [keys[0], ...distractors]
      .map(k => ({ key: k, def: MW_DEFS[k], correct: correctKeys.has(k) }))
      .sort(() => Math.random() - 0.5);
    return { options };
  }, [word.id]);

  const { picked, choose, advance } = useGradedAdvance(onDone, built?.options);

  if (!built) return <RecallCard word={word} revealed />;

  const pick = (i) => choose(i, built.options[i].correct);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
      <DrillHeading label="Measure word" color="var(--mn-skill-recall)"
        note="Which measure word does this noun take?" />
      <button onClick={() => speak(word.hanzi)} className="mn-hanzi"
              style={{ fontSize: 56, fontWeight: 300, lineHeight: 1, background: 'transparent' }}>
        {word.hanzi}
      </button>
      <div className="mn-gloss">{word.pinyin} · {word.english}</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, width: '100%' }}>
        {built.options.map((opt, i) => {
          const showCorrect = picked != null && opt.correct;
          const showWrong = picked === i && !opt.correct;
          const border = showCorrect ? 'var(--mn-success)' : showWrong ? 'var(--mn-danger)' : 'transparent';
          const bg = showCorrect ? 'color-mix(in oklab, var(--mn-success) 14%, var(--mn-surface-2))'
                   : showWrong ? 'color-mix(in oklab, var(--mn-danger) 14%, var(--mn-surface-2))'
                   : 'var(--mn-surface-2)';
          return (
            <button
              key={opt.key}
              onClick={() => pick(i)}
              disabled={picked != null}
              className={optFeedbackClass(showCorrect, showWrong)}
              style={{
                display: 'flex', alignItems: 'center', gap: 10, textAlign: 'left',
                padding: '14px 16px', borderRadius: 14, background: bg,
                border: `2px solid ${border}`, color: 'var(--mn-text)',
                transition: 'border-color 200ms ease, background 200ms ease',
                cursor: picked != null ? 'default' : 'pointer',
              }}
            >
              <span className="mn-hanzi" style={{ fontSize: 26, lineHeight: 1, fontWeight: 400 }}>{opt.def.hz}</span>
              <span style={{ minWidth: 0 }}>
                <span className="mn-mono mn-caption" style={{ display: 'block' }}>{opt.def.py}</span>
                {picked != null && (
                  <span className="mn-caption mn-enter" style={{ display: 'block' }}>{opt.def.en}</span>
                )}
              </span>
            </button>
          );
        })}
      </div>
      {picked != null && <ContinueButton onClick={advance} />}
    </div>
  );
}

// In-context drill — the word inside a sentence, "what does it mean HERE?".
// Self-grading MC: the correct English vs two distractor meanings. Trains
// reading comprehension (working a word's sense out from its context), so it's
// graded on reading. Reuses clozeSample for a sentence that contains the word.
function InContextCard({ word, onDone }) {
  const built = useMemo(() => {
    const sample = clozeSample(word);
    if (!sample) return null;
    const norm = s => (s || '').toLowerCase().split(/[,;(]/)[0].trim();
    const used = new Set([norm(word.english)]);
    const distractors = [];
    // Bank-first: pedagogically confusable meanings for this exact word. Each
    // resolves to a real vocab; keep its english as the foil option. Anything
    // sharing the answer's meaning is dropped so no "wrong" option is secretly
    // right; unresolved/absent entries just leave the shortfall to the fallback.
    for (const d of bankDistractors(word.id, { count: 2, exclude: new Set([word.id]), resolve: id => VOCAB_BY_ID[id] })) {
      const k = norm(d.english);
      if (used.has(k)) continue;
      used.add(k); distractors.push(d.english);
      if (distractors.length >= 2) break;
    }
    // Fallback fill: same word-type, then any word — original behaviour, unchanged.
    if (distractors.length < 2) {
      const sameType = vocab.filter(v => v.id !== word.id && v.type === word.type && !used.has(norm(v.english)));
      const pool = sameType.length >= 2 ? sameType : vocab.filter(v => v.id !== word.id && !used.has(norm(v.english)));
      for (const v of [...pool].sort(() => Math.random() - 0.5)) {
        const k = norm(v.english);
        if (used.has(k)) continue;
        used.add(k); distractors.push(v.english);
        if (distractors.length >= 2) break;
      }
    }
    if (distractors.length < 2) return null;
    const options = [{ text: word.english, correct: true }, ...distractors.map(t => ({ text: t, correct: false }))]
      .sort(() => Math.random() - 0.5);
    return { sample, options };
  }, [word.id]);

  const { picked, choose, advance } = useGradedAdvance(onDone, built?.options);

  // The sentence is the subject: E plays it, S slows it; R plays the isolated
  // headword. Hook before the early return to keep hook order stable.
  const bz = built?.sample?.zh;
  const audio = useCardAudio({
    word: () => speak(word.hanzi, { wait: true }),
    sentence: bz ? () => speakSentence(bz, { wait: true }) : null,
    slow: bz ? () => speakSentence(bz, { rate: 0.6, wait: true }) : null,
    slowTarget: 'sentence',
  });

  if (!built) return <RecallCard word={word} revealed />;

  const { sample } = built;
  const idx = sample.zh.indexOf(word.hanzi);
  const before = sample.zh.slice(0, idx);
  const after = sample.zh.slice(idx + word.hanzi.length);

  const pick = (i) => choose(i, built.options[i].correct);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
      <DrillHeading label="In context" color="var(--mn-skill-reading)"
        note="What does the highlighted word mean here?" />
      <button onClick={audio.playSentence} className={`mn-hanzi${audio.playing === 'sentence' ? ' mn-speaking' : ''}`}
        style={{ fontSize: 34, lineHeight: 1.5, textAlign: 'center', background: 'transparent' }}>
        {before}
        <span style={{ color: 'var(--mn-skill-reading)', fontWeight: 500 }}>{word.hanzi}</span>
        {after}
      </button>
      <div className="mn-mono mn-caption" style={{ fontSize: 15 }}>{sample.py}</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, width: '100%' }}>
        {built.options.map((opt, i) => {
          const showCorrect = picked != null && opt.correct;
          const showWrong = picked === i && !opt.correct;
          const border = showCorrect ? 'var(--mn-success)' : showWrong ? 'var(--mn-danger)' : 'transparent';
          const bg = showCorrect ? 'color-mix(in oklab, var(--mn-success) 14%, var(--mn-surface-2))'
                   : showWrong ? 'color-mix(in oklab, var(--mn-danger) 14%, var(--mn-surface-2))'
                   : 'var(--mn-surface-2)';
          return (
            <button
              key={opt.text + i}
              onClick={() => pick(i)}
              disabled={picked != null}
              className={optFeedbackClass(showCorrect, showWrong)}
              style={{
                padding: '14px 16px', borderRadius: 14, background: bg,
                border: `2px solid ${border}`, color: 'var(--mn-text)',
                fontSize: 16, fontWeight: 500, textAlign: 'center',
                transition: 'border-color 200ms ease, background 200ms ease',
                cursor: picked != null ? 'default' : 'pointer',
              }}
            >
              {opt.text}
            </button>
          );
        })}
      </div>
      {picked != null && (
        <div className="mn-enter mn-body" style={{ marginTop: 2, color: 'var(--mn-text-2)', textAlign: 'center' }}>
          {sample.en}
        </div>
      )}
      {picked != null && <ContinueButton onClick={advance} />}
    </div>
  );
}

// Collocation drill — "which word completes the sentence?" A curated sentence
// with a blank where only ONE of two near-synonyms fits; the foil is the
// plausible wrong choice. Self-grading 2-option MC; the rule note is revealed
// after answering. Production output practice → graded on production.
function CollocationCard({ word, onDone }) {
  const built = useMemo(() => {
    const pairs = collocationPairsFor(word);
    if (!pairs.length) return null;
    const pair = pairs[0];
    const pyOf = (hz) => vocab.find(v => v.hanzi === hz)?.pinyin || '';
    const options = [
      { hanzi: pair.correctHanzi, py: word.pinyin, correct: true },
      { hanzi: pair.foilHanzi, py: pyOf(pair.foilHanzi), correct: false },
    ].sort(() => Math.random() - 0.5);
    return { pair, options };
  }, [word.id]);

  const { picked, choose, advance } = useGradedAdvance(onDone, built?.options);

  if (!built) return <RecallCard word={word} revealed />;

  const { pair } = built;
  const [before, after] = pair.sentence.split('＿＿');
  const pick = (i) => choose(i, built.options[i].correct);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
      <DrillHeading label="Collocation" color="var(--mn-skill-production)"
        note="Which word completes the sentence?" />
      <div className="mn-hanzi" style={{ fontSize: 34, lineHeight: 1.5, textAlign: 'center' }}>
        {before}
        <span style={{ color: picked != null ? 'var(--mn-skill-production)' : 'var(--mn-text-3)', fontWeight: 500 }}>
          {picked != null ? pair.correctHanzi : '＿＿'}
        </span>
        {after}
      </div>
      <div className="mn-mono mn-caption" style={{ fontSize: 15 }}>{pair.pinyin}</div>
      <div style={{ display: 'flex', gap: 10, width: '100%' }}>
        {built.options.map((opt, i) => {
          const showCorrect = picked != null && opt.correct;
          const showWrong = picked === i && !opt.correct;
          const border = showCorrect ? 'var(--mn-success)' : showWrong ? 'var(--mn-danger)' : 'transparent';
          const bg = showCorrect ? 'color-mix(in oklab, var(--mn-success) 14%, var(--mn-surface-2))'
                   : showWrong ? 'color-mix(in oklab, var(--mn-danger) 14%, var(--mn-surface-2))'
                   : 'var(--mn-surface-2)';
          return (
            <button
              key={opt.hanzi}
              onClick={() => pick(i)}
              disabled={picked != null}
              className={optFeedbackClass(showCorrect, showWrong)}
              style={{
                flex: 1, padding: '14px 12px', borderRadius: 14, background: bg,
                border: `2px solid ${border}`, color: 'var(--mn-text)',
                display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2,
                transition: 'border-color 200ms ease, background 200ms ease',
                cursor: picked != null ? 'default' : 'pointer',
              }}
            >
              <span className="mn-hanzi" style={{ fontSize: 24, fontWeight: 400 }}>{opt.hanzi}</span>
              {opt.py && <span className="mn-mono mn-caption">{opt.py}</span>}
            </button>
          );
        })}
      </div>
      {picked != null && (
        <div className="mn-enter" style={{ textAlign: 'center' }}>
          <div className="mn-gloss">{pair.english}</div>
          {pair.note && (
            <div className="mn-caption" style={{ color: 'var(--mn-text-3)', marginTop: 6 }}>{pair.note}</div>
          )}
        </div>
      )}
      {picked != null && <ContinueButton onClick={advance} />}
    </div>
  );
}

// Radical-recall drill — a reveal+rate flashcard for character components. Shows
// a radical (its in-word form); the learner recalls what it means and which
// characters use it, then reveals the meaning, a mnemonic, and example chars (the
// source word's char highlighted). Builds character-structure knowledge → graded
// on writing.
function RadicalRecallCard({ word, revealed }) {
  const { isDesktop } = useViewport();
  const r = radicalForWord(word);
  if (!r) return <RecallCard word={word} revealed={revealed} />; // safety: shouldn't be picked
  const { char, def } = r;
  const glyph = def.form || def.hz;
  // Fewer example characters on mobile (the reveal already carries meaning +
  // mnemonic + a "seen in" line) so the wrapped grid stays within one screen.
  const examples = [...new Set(def.chars)].slice(0, isDesktop ? 8 : 6);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14 }}>
      <DrillHeading label="Radical" color="var(--mn-skill-writing)"
        note="Recall its meaning and characters that use it" />
      <div className="mn-hanzi" style={{ fontSize: 96, lineHeight: 1, color: 'var(--mn-skill-writing)' }}>{glyph}</div>
      {def.form && def.form !== def.hz && (
        <div className="mn-caption" style={{ color: 'var(--mn-text-3)' }}>standalone form {def.hz}</div>
      )}
      {revealed && (
        <div className="mn-enter" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
          <div className="mn-title-2" style={{ color: 'var(--mn-skill-writing)' }}>{def.meaning}</div>
          <div className="mn-caption" style={{ color: 'var(--mn-text-3)', maxWidth: 320, textAlign: 'center' }}>{def.mnemonic}</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'center', marginTop: 8 }}>
            {examples.map(c => (
              <span key={c} className="mn-hanzi" style={{
                fontSize: 22, padding: '4px 10px', borderRadius: 8,
                background: c === char ? 'color-mix(in oklab, var(--mn-skill-writing) 18%, transparent)' : 'var(--mn-surface-2)',
                color: c === char ? 'var(--mn-skill-writing)' : 'var(--mn-text)',
              }}>{c}</span>
            ))}
          </div>
          <div className="mn-caption" style={{ marginTop: 6, color: 'var(--mn-text-2)' }}>
            seen in {word.hanzi} · {word.english}
          </div>
        </div>
      )}
    </div>
  );
}

// Grammar drill — a reveal+rate flashcard for particles and prepositions. Shows
// the word; the learner recalls how it works in a sentence, then reveals its
// function, the pattern, a usage tip, and worked examples. Sentence-pattern
// comprehension → graded on reading.
function GrammarCard({ word, revealed }) {
  const { isDesktop } = useViewport();
  const g = grammarInfoFor(word);
  // The headword is the subject (R/S). E plays the first worked example. Hook
  // before the early return to keep hook order stable.
  const ex0 = g?.examples?.[0];
  const audio = useCardAudio({
    word: () => speak(word.hanzi, { wait: true }),
    sentence: ex0?.zh ? () => speakSentence(ex0.zh, { wait: true }) : null,
    slow: () => speak(word.hanzi, { rate: 0.6, wait: true }),
    slowTarget: 'word',
  });
  if (!g) return <RecallCard word={word} revealed={revealed} />; // safety: shouldn't be picked
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
      <DrillHeading label="Grammar" color="var(--mn-skill-reading)"
        note="Recall how this word works in a sentence" />
      <button onClick={audio.playWord} className={`mn-hanzi${audio.playing === 'word' ? ' mn-speaking' : ''}`}
        style={{ fontSize: 76, fontWeight: 300, lineHeight: 1, background: 'transparent' }}>
        {word.hanzi}
      </button>
      <div className="mn-mono mn-caption">{word.pinyin}</div>
      {revealed && (
        <div className="mn-enter" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, width: '100%' }}>
          <div className="mn-title-3" style={{ color: 'var(--mn-skill-reading)' }}>{g.function}</div>
          {g.pattern && <div className="mn-mono mn-caption" style={{ color: 'var(--mn-text-2)' }}>{g.pattern}</div>}
          {g.tip && (
            <div className="mn-body" style={{ color: 'var(--mn-text-2)', maxWidth: 360, textAlign: 'center' }}>{g.tip}</div>
          )}
          {/* Two worked examples on desktop; ONE on mobile so the reveal (function
              + pattern + tip + example) clears the viewport. One example is enough
              to anchor the pattern — grading is unchanged. */}
          {(g.examples || []).slice(0, isDesktop ? 2 : 1).map((ex, i) => (
            <div key={i} style={{ marginTop: 6, padding: '10px 14px', borderRadius: 12,
              background: 'var(--mn-surface-2)', width: '100%', textAlign: 'left' }}>
              <SentenceLine zh={ex.zh} py={ex.py} hanziStyle={{ fontSize: 26 }} style={{ marginBottom: 2 }}
                onPlay={i === 0 ? audio.playSentence : undefined}
                speaking={i === 0 && audio.playing === 'sentence'} />
              <div className="mn-gloss">{ex.en}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// Spot-the-radical drill — show a character; pick which radical it contains.
// Self-grading MC. Distractors are other radicals' glyphs, excluding any radical
// the character actually has (so there's exactly one right answer). Reveals the
// radical's meaning. Character-structure awareness → graded on writing.
function SpotRadicalCard({ word, onDone }) {
  const built = useMemo(() => {
    const r = radicalForWord(word);
    if (!r) return null;
    const { char, def } = r;
    const correctGlyph = def.form || def.hz;
    // Glyphs of every radical this char contains — never offer one as a foil.
    const charGlyphs = new Set(
      getRadicalsForChar(char).map(k => RADICAL_DEFS[k]?.form || RADICAL_DEFS[k]?.hz).filter(Boolean)
    );
    const seen = new Set([correctGlyph]);
    const distractors = [];
    for (const d of Object.values(RADICAL_DEFS).sort(() => Math.random() - 0.5)) {
      const g = d.form || d.hz;
      if (charGlyphs.has(g) || seen.has(g)) continue;
      seen.add(g); distractors.push(g);
      if (distractors.length >= 3) break;
    }
    if (distractors.length < 3) return null;
    const options = [correctGlyph, ...distractors]
      .map(g => ({ glyph: g, correct: g === correctGlyph }))
      .sort(() => Math.random() - 0.5);
    return { char, def, options };
  }, [word.id]);

  const { picked, choose, advance } = useGradedAdvance(onDone, built?.options);

  if (!built) return <RecallCard word={word} revealed />;

  const pick = (i) => choose(i, built.options[i].correct);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
      <DrillHeading label="Spot the radical" color="var(--mn-skill-writing)"
        note="Which radical does this character contain?" />
      <button onClick={() => speak(built.char)} className="mn-hanzi"
        style={{ fontSize: 80, fontWeight: 300, lineHeight: 1, background: 'transparent' }}>
        {built.char}
      </button>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, width: '100%' }}>
        {built.options.map((opt, i) => {
          const showCorrect = picked != null && opt.correct;
          const showWrong = picked === i && !opt.correct;
          const border = showCorrect ? 'var(--mn-success)' : showWrong ? 'var(--mn-danger)' : 'transparent';
          const bg = showCorrect ? 'color-mix(in oklab, var(--mn-success) 14%, var(--mn-surface-2))'
                   : showWrong ? 'color-mix(in oklab, var(--mn-danger) 14%, var(--mn-surface-2))'
                   : 'var(--mn-surface-2)';
          return (
            <button
              key={opt.glyph + i}
              onClick={() => pick(i)}
              disabled={picked != null}
              className={optFeedbackClass(showCorrect, showWrong)}
              style={{
                padding: '14px 12px', borderRadius: 14, background: bg,
                border: `2px solid ${border}`, color: 'var(--mn-text)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                transition: 'border-color 200ms ease, background 200ms ease',
                cursor: picked != null ? 'default' : 'pointer',
              }}
            >
              <span className="mn-hanzi" style={{ fontSize: 32, fontWeight: 400, lineHeight: 1 }}>{opt.glyph}</span>
            </button>
          );
        })}
      </div>
      {picked != null && (
        <div className="mn-enter mn-body" style={{ color: 'var(--mn-text-2)', textAlign: 'center' }}>
          {built.def.form || built.def.hz} · {built.def.meaning}
        </div>
      )}
      {picked != null && <ContinueButton onClick={advance} />}
    </div>
  );
}

// Word-family drill — "spot the odd one out". Three members of a curated lexical
// family (Four Seasons, Compass Points, …) plus one intruder; tap the word that
// doesn't belong. Self-grading; the family name is revealed after. Trains the
// semantic grouping that aids reading recall → graded on reading.
function WordFamilyCard({ word, onDone }) {
  const built = useMemo(() => {
    const wf = wordFamilyFor(word);
    if (!wf) return null;
    const { family, members } = wf;
    const memberIds = new Set(members.map(m => m.id));
    const others = members.filter(m => m.id !== word.id).sort(() => Math.random() - 0.5).slice(0, 2);
    if (others.length < 2) return null;
    const fam3 = [word, ...others];
    // Intruder: not in this family, ideally a different type so it reads as a
    // genuine outsider rather than a near-member.
    const pool = vocab.filter(v => !memberIds.has(v.id));
    const diffType = pool.filter(v => v.type && v.type !== word.type);
    const from = diffType.length ? diffType : pool;
    const intruder = from[Math.floor(Math.random() * from.length)];
    if (!intruder) return null;
    const options = [...fam3.map(m => ({ word: m, intruder: false })), { word: intruder, intruder: true }]
      .sort(() => Math.random() - 0.5);
    return { family, options };
  }, [word.id]);

  // Odd-one-out: the "correct" pick is the intruder, so map it onto `correct`
  // for the shared number-key selection.
  const { picked, choose, advance } = useGradedAdvance(onDone, built?.options?.map(o => ({ correct: o.intruder })));

  if (!built) return <RecallCard word={word} revealed />;

  const pick = (i) => choose(i, built.options[i].intruder);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
      <DrillHeading label="Word family" color="var(--mn-skill-reading)"
        note="Which word doesn't belong?" />
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, width: '100%' }}>
        {built.options.map((opt, i) => {
          // After answering: the intruder is the right pick → green; a wrong pick
          // (a real family member) → red.
          const showCorrect = picked != null && opt.intruder;
          const showWrong = picked === i && !opt.intruder;
          const border = showCorrect ? 'var(--mn-success)' : showWrong ? 'var(--mn-danger)' : 'transparent';
          const bg = showCorrect ? 'color-mix(in oklab, var(--mn-success) 14%, var(--mn-surface-2))'
                   : showWrong ? 'color-mix(in oklab, var(--mn-danger) 14%, var(--mn-surface-2))'
                   : 'var(--mn-surface-2)';
          return (
            <button
              key={opt.word.id}
              onClick={() => pick(i)}
              disabled={picked != null}
              className={optFeedbackClass(showCorrect, showWrong)}
              style={{
                padding: '16px 12px', borderRadius: 14, background: bg,
                border: `2px solid ${border}`, color: 'var(--mn-text)',
                display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3,
                transition: 'border-color 200ms ease, background 200ms ease',
                cursor: picked != null ? 'default' : 'pointer',
              }}
            >
              <span className="mn-hanzi" style={{ fontSize: 26, fontWeight: 400, lineHeight: 1 }}>{opt.word.hanzi}</span>
              <span className="mn-mono mn-caption">{opt.word.pinyin}</span>
              {picked != null && <span className="mn-caption mn-enter">{opt.word.english}</span>}
            </button>
          );
        })}
      </div>
      {picked != null && (
        <div className="mn-enter mn-body" style={{ color: 'var(--mn-text-2)', textAlign: 'center' }}>
          Family: {built.family.icon} {built.family.name}
        </div>
      )}
      {picked != null && <ContinueButton onClick={advance} />}
    </div>
  );
}

// "How to tell them apart" tip for a confusable pair. The tips file is keyed by
// the two characters joined with "|" in sorted (code-point) order, so build that
// key regardless of argument order. Returns the { tip, contrast, etymology }
// object, or null when the pair has no curated tip (e.g. sub-character foils).
function tipForPair(a, b) {
  if (!a || !b) return null;
  const key = a < b ? `${a}|${b}` : `${b}|${a}`;
  return CONFUSABLE_TIPS[key] || null;
}

// Look-alikes drill — two visually confusable characters; pick the one that
// means the prompt. Self-grading 2-option MC. After answering, both options show
// their pinyin/meaning so the learner sees exactly how the look-alike differs.
// On a wrong pick we also surface the curated "how to tell them apart" tip (when
// one exists) — that's the teaching moment. Visual identification → graded on reading.
function LookAlikesCard({ word, onDone }) {
  const built = useMemo(() => {
    const foil = confusableFoilFor(word);
    if (!foil) return null;
    const meaning = (word.english || '').split(/[,;(]/)[0].trim();
    const options = [
      { hanzi: word.hanzi, py: word.pinyin, en: meaning, correct: true },
      { hanzi: foil.char, py: foil.pinyin, en: foil.english, correct: false },
    ].sort(() => Math.random() - 0.5);
    // Foil's vocab id (or null for a sub-character component with no vocab entry).
    // On a wrong answer this becomes the confusedWith key so the teacher
    // "confused pairs" analytics see this look-alike mix-up. null → record nothing.
    // Curated disambiguation tip for this pair (null for the many sub-character
    // foils absent from the 188-entry tips file) — shown as post-answer feedback.
    return { meaning, options, foilVocabId: foil.id || null, tip: tipForPair(word.hanzi, foil.char) };
  }, [word.id]);

  // Wrap onDone so a WRONG pick carries the foil's vocab id through to grading,
  // matching classic's charDisc confusedWith tracking. A correct pick passes no id.
  const done = (ok) => onDone(ok, !ok && built?.foilVocabId ? { confusedWithId: built.foilVocabId } : undefined);
  const { picked, choose, advance } = useGradedAdvance(done, built?.options);

  if (!built) return <RecallCard word={word} revealed />;

  const pick = (i) => choose(i, built.options[i].correct);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
      <DrillHeading label="Look-alikes" color="var(--mn-skill-reading)"
        note={`Which character means “${built.meaning}”?`} />
      <button onClick={() => speak(word.hanzi)} className="mn-mono"
        style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--mn-text-2)', fontSize: 16 }}>
        {word.pinyin}
      </button>
      <div style={{ display: 'flex', gap: 12, width: '100%' }}>
        {built.options.map((opt, i) => {
          const showCorrect = picked != null && opt.correct;
          const showWrong = picked === i && !opt.correct;
          const border = showCorrect ? 'var(--mn-success)' : showWrong ? 'var(--mn-danger)' : 'transparent';
          const bg = showCorrect ? 'color-mix(in oklab, var(--mn-success) 14%, var(--mn-surface-2))'
                   : showWrong ? 'color-mix(in oklab, var(--mn-danger) 14%, var(--mn-surface-2))'
                   : 'var(--mn-surface-2)';
          return (
            <button
              key={opt.hanzi + i}
              onClick={() => pick(i)}
              disabled={picked != null}
              className={optFeedbackClass(showCorrect, showWrong)}
              style={{
                flex: 1, padding: '20px 12px', borderRadius: 16, background: bg,
                border: `2px solid ${border}`, color: 'var(--mn-text)',
                display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4,
                transition: 'border-color 200ms ease, background 200ms ease',
                cursor: picked != null ? 'default' : 'pointer',
              }}
            >
              <span className="mn-hanzi" style={{ fontSize: 52, fontWeight: 400, lineHeight: 1 }}>{opt.hanzi}</span>
              {picked != null && (
                <span className="mn-enter" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                  {opt.py && <span className="mn-mono mn-caption">{opt.py}</span>}
                  {opt.en && <span className="mn-caption" style={{ color: 'var(--mn-text-3)' }}>{opt.en}</span>}
                </span>
              )}
            </button>
          );
        })}
      </div>
      {/* After a WRONG pick, surface the curated "how to tell them apart" tip when
          one exists. Degrades cleanly: no tip → nothing renders (no empty space). */}
      {picked != null && !built.options[picked].correct && built.tip && (
        <div className="mn-enter" style={{
          width: '100%', padding: '12px 14px', borderRadius: 12,
          background: 'var(--mn-surface-2)', textAlign: 'left',
          display: 'flex', flexDirection: 'column', gap: 4,
        }}>
          <span className="mn-body" style={{ color: 'var(--mn-text)', fontSize: 14, lineHeight: 1.45 }}>
            {built.tip.tip}
          </span>
          {built.tip.contrast && (
            <span className="mn-caption" style={{ color: 'var(--mn-text-3)', fontSize: 12, lineHeight: 1.4 }}>
              {built.tip.contrast}
            </span>
          )}
        </div>
      )}
      {picked != null && <ContinueButton onClick={advance} />}
    </div>
  );
}

// Pick-the-character drill — meaning (+ pinyin) → choose the right hanzi from
// four. The inverse of Recall (which goes character → meaning); tests that the
// learner can summon a word's WRITTEN form, so it's graded on writing.
function PickCharacterCard({ word, onDone }) {
  const built = useMemo(() => {
    const random = pickCharDistractors(word);
    if (!random) return null; // gate: need 3 meaning-distinct foils
    const norm = s => (s || '').toLowerCase().split(/[,;(]/)[0].trim();
    // Bank-first: pedagogically confusable words make sharper hanzi foils than
    // random ones. Draw up to 3, keeping them meaning-distinct from the answer and
    // from each other; whatever the bank can't supply is filled from the random
    // pool below (so a word with no bank entry behaves exactly as before).
    const usedEn = new Set([norm(word.english)]);
    // Options render as bare hanzi (opt.word.hanzi), so a foil that's a DIFFERENT
    // meaning-entry of the SAME character (distinct id + english, e.g. 钟 "bell"
    // vs 钟 "clock") would show as a second identical glyph — an unanswerable card.
    // Guard every foil on hanzi too, seeded with the answer's own character.
    const usedHanzi = new Set([word.hanzi]);
    const bankFoils = [];
    for (const d of bankDistractors(word.id, { count: 3, exclude: new Set([word.id]), resolve: id => VOCAB_BY_ID[id] })) {
      const k = norm(d.english);
      if (usedEn.has(k) || usedHanzi.has(d.hanzi)) continue;
      usedEn.add(k); usedHanzi.add(d.hanzi); bankFoils.push(d);
    }
    // Merge bank foils + random fill to 3 meaning-distinct foils.
    const merged = [...bankFoils];
    const mergedIds = new Set([word.id, ...merged.map(v => v.id)]);
    for (const v of random) {
      if (merged.length >= 3) break;
      if (mergedIds.has(v.id) || usedEn.has(norm(v.english)) || usedHanzi.has(v.hanzi)) continue;
      merged.push(v); mergedIds.add(v.id); usedEn.add(norm(v.english)); usedHanzi.add(v.hanzi);
    }
    const baseFoils = merged.slice(0, 3);
    // Swap one foil for a look-alike (personal confusion first, else a curated
    // confusable) so this MC also trains look-alike discrimination. Capped at one;
    // the rest stay meaning-distinct foils so difficulty holds. The confusable is
    // real vocab (id:null sub-character foils are filtered out), never the answer
    // or a duplicate of another option.
    const used = new Set([word.id, ...baseFoils.map(v => v.id)]);
    const confusable = confusableVocabDistractor(word, used);
    const distractors = confusable ? [confusable, ...baseFoils.slice(0, 2)] : baseFoils;
    const options = [word, ...distractors]
      .map(w => ({ word: w, correct: w.id === word.id }))
      .sort(() => Math.random() - 0.5);
    return { options };
  }, [word.id]);

  const { picked, choose, advance } = useGradedAdvance(onDone, built?.options);

  if (!built) return <RecallCard word={word} revealed />;

  const pick = (i) => choose(i, built.options[i].correct);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
      <DrillHeading label="Pick character" color="var(--mn-skill-writing)"
        note="Choose the character for this word" />
      <div className="mn-title-2">{word.english}</div>
      <button onClick={() => speak(word.hanzi)} className="mn-mono"
        style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--mn-text-2)', fontSize: 16, marginTop: -6 }}>
        {word.pinyin}
      </button>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, width: '100%' }}>
        {built.options.map((opt, i) => {
          const showCorrect = picked != null && opt.correct;
          const showWrong = picked === i && !opt.correct;
          const border = showCorrect ? 'var(--mn-success)' : showWrong ? 'var(--mn-danger)' : 'transparent';
          const bg = showCorrect ? 'color-mix(in oklab, var(--mn-success) 14%, var(--mn-surface-2))'
                   : showWrong ? 'color-mix(in oklab, var(--mn-danger) 14%, var(--mn-surface-2))'
                   : 'var(--mn-surface-2)';
          return (
            <button
              key={opt.word.id}
              onClick={() => pick(i)}
              disabled={picked != null}
              className={optFeedbackClass(showCorrect, showWrong)}
              style={{
                padding: '16px 12px', borderRadius: 14, background: bg,
                border: `2px solid ${border}`, color: 'var(--mn-text)',
                display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3,
                transition: 'border-color 200ms ease, background 200ms ease',
                cursor: picked != null ? 'default' : 'pointer',
              }}
            >
              <span className="mn-hanzi" style={{ fontSize: 32, fontWeight: 400, lineHeight: 1.1 }}>{opt.word.hanzi}</span>
              {picked != null && <span className="mn-mono mn-caption mn-enter">{opt.word.pinyin}</span>}
            </button>
          );
        })}
      </div>
      {picked != null && <ContinueButton onClick={advance} />}
    </div>
  );
}

// Build-the-word drill — assemble a compound from its component characters in
// order. Given the meaning + pinyin, tap the component tiles (mixed with two
// distractor characters) into the slots; it auto-grades when full. Tapping a
// placed tile pops it back while you're still filling. Self-grading → writing.
function ComponentBuildCard({ word, onDone }) {
  const built = useMemo(() => {
    const parts = buildWordParts(word);
    if (!parts) return null;
    const chars = parts.map(p => p.char);
    const compSet = new Set(chars);
    const pool = vocab.filter(v => [...v.hanzi].length === 1 && !compSet.has(v.hanzi)).map(v => v.hanzi);
    const distractors = [...new Set(pool)].sort(() => Math.random() - 0.5).slice(0, 2);
    const tiles = [...chars, ...distractors].sort(() => Math.random() - 0.5);
    return { parts, chars, tiles, target: word.hanzi };
  }, [word.id]);

  const [placed, setPlaced] = useState([]); // tile indices, in tap order
  const [result, setResult] = useState(null); // null | true | false
  useAdvanceOnKey(result != null, () => onDone(result));
  const tileKeys = useTileKeys();

  if (!built) return <RecallCard word={word} revealed />;
  const { tiles, target } = built;
  const used = new Set(placed);

  const tapTile = (idx) => {
    if (result != null || used.has(idx) || placed.length >= target.length) return;
    const next = [...placed, idx];
    setPlaced(next);
    if (next.length === target.length) {
      const assembled = next.map(i => tiles[i]).join('');
      setResult(assembled === target);
    }
  };
  const popPlaced = (pos) => {
    if (result != null) return; // locked once graded
    setPlaced(placed.filter((_, i) => i !== pos));
  };
  tileKeys.current = {
    active: result == null, tileCount: tiles.length,
    place: tapTile, popLast: () => popPlaced(placed.length - 1),
  };

  const slotBorder = result == null ? 'var(--mn-text-3)'
    : result ? 'var(--mn-success)' : 'var(--mn-danger)';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
      <DrillHeading label="Build the word" color="var(--mn-skill-writing)"
        note="Tap the characters in order to build the word" />
      <div className="mn-title-2">{word.english}</div>
      <button onClick={() => speak(word.hanzi)} className="mn-mono"
        style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--mn-text-2)', fontSize: 16, marginTop: -6 }}>
        {word.pinyin}
      </button>

      {/* Answer slots — tap a filled slot to pop it back (while unsolved). */}
      <div style={{ display: 'flex', gap: 8 }}>
        {Array.from({ length: target.length }).map((_, pos) => {
          const tileIdx = placed[pos];
          const filled = tileIdx != null;
          return (
            <button
              key={pos}
              onClick={() => filled && popPlaced(pos)}
              disabled={!filled || result != null}
              style={{
                width: 56, height: 56, borderRadius: 12,
                border: `2px solid color-mix(in oklab, ${slotBorder} ${filled ? 70 : 30}%, transparent)`,
                background: filled ? 'var(--mn-surface-2)' : 'transparent',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                cursor: filled && result == null ? 'pointer' : 'default',
              }}
            >
              <span className="mn-hanzi" style={{ fontSize: 30, fontWeight: 400 }}>{filled ? tiles[tileIdx] : ''}</span>
            </button>
          );
        })}
      </div>

      {/* Tile rack */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
        {tiles.map((c, idx) => (
          <button
            key={idx}
            onClick={() => tapTile(idx)}
            disabled={used.has(idx) || result != null}
            style={{
              minWidth: 52, height: 52, padding: '0 12px', borderRadius: 12,
              background: 'var(--mn-surface-2)', border: '2px solid transparent',
              color: 'var(--mn-text)', opacity: used.has(idx) ? 0.28 : 1,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              cursor: used.has(idx) || result != null ? 'default' : 'pointer',
              transition: 'opacity 160ms ease',
            }}
          >
            <span className="mn-hanzi" style={{ fontSize: 28, fontWeight: 400 }}>{c}</span>
          </button>
        ))}
      </div>
      {result != null && <ContinueButton onClick={() => onDone(result)} />}
    </div>
  );
}

// Dictation drill — hear the word with no text on screen, then spell it out by
// tapping its characters (mixed with two distractor chars) into the slots in
// order. The audio-only prompt makes this a listening task that also exercises
// orthography → graded on listening. Reveals the word + pinyin + meaning once
// solved. Multi-character words only (gated by dictationChars).
function DictationCard({ word, onDone }) {
  const built = useMemo(() => {
    const chars = dictationChars(word);
    if (!chars) return null;
    const compSet = new Set(chars);
    const pool = vocab.filter(v => [...v.hanzi].length === 1 && !compSet.has(v.hanzi)).map(v => v.hanzi);
    const distractors = [...new Set(pool)].sort(() => Math.random() - 0.5).slice(0, 2);
    const tiles = [...chars, ...distractors].sort(() => Math.random() - 0.5);
    return { chars, tiles, target: word.hanzi };
  }, [word.id]);

  const [placed, setPlaced] = useState([]); // tile indices, in tap order
  const [result, setResult] = useState(null); // null | true | false
  useAdvanceOnKey(result != null, () => onDone(result));
  const tileKeys = useTileKeys();
  const playedRef = useRef(false);
  useEffect(() => {
    if (!playedRef.current) {
      playedRef.current = true;
      const t = setTimeout(() => speak(word.hanzi), 220);
      return () => clearTimeout(t);
    }
  }, [word.hanzi]);

  if (!built) return <ListeningCard word={word} revealed />; // safety: shouldn't be picked
  const { tiles, target } = built;
  const used = new Set(placed);

  const tapTile = (idx) => {
    if (result != null || used.has(idx) || placed.length >= target.length) return;
    const next = [...placed, idx];
    setPlaced(next);
    if (next.length === target.length) {
      const assembled = next.map(i => tiles[i]).join('');
      setResult(assembled === target);
    }
  };
  const popPlaced = (pos) => {
    if (result != null) return; // locked once graded
    setPlaced(placed.filter((_, i) => i !== pos));
  };
  tileKeys.current = {
    active: result == null, tileCount: tiles.length,
    place: tapTile, popLast: () => popPlaced(placed.length - 1),
  };

  const slotBorder = result == null ? 'var(--mn-text-3)'
    : result ? 'var(--mn-success)' : 'var(--mn-danger)';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
      <DrillHeading label="Dictation" color="var(--mn-skill-listening)"
        note="Listen, then spell the word with the tiles" />
      <button
        onClick={() => speak(word.hanzi)}
        aria-label="Play audio"
        style={{
          width: 96, height: 96, borderRadius: '50%',
          background: 'color-mix(in oklab, var(--mn-skill-listening) 14%, transparent)',
          color: 'var(--mn-skill-listening)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          transition: 'transform 160ms ease',
        }}
        onPointerDown={e => { e.currentTarget.style.transform = 'scale(0.96)'; }}
        onPointerUp={e => { e.currentTarget.style.transform = 'scale(1)'; }}
        onPointerLeave={e => { e.currentTarget.style.transform = 'scale(1)'; }}
      >
        <SpeakerGlyph size={40} />
      </button>
      <button
        onClick={() => speak(word.hanzi, { rate: 0.6 })}
        className="mn-pill"
        style={{ background: 'color-mix(in oklab, var(--mn-skill-listening) 12%, transparent)',
                 color: 'var(--mn-skill-listening)' }}
      >
        Slow ½×
      </button>

      {/* Answer slots — tap a filled slot to pop it back (while unsolved). */}
      <div style={{ display: 'flex', gap: 8 }}>
        {Array.from({ length: target.length }).map((_, pos) => {
          const tileIdx = placed[pos];
          const filled = tileIdx != null;
          return (
            <button
              key={pos}
              onClick={() => filled && popPlaced(pos)}
              disabled={!filled || result != null}
              style={{
                width: 56, height: 56, borderRadius: 12,
                border: `2px solid color-mix(in oklab, ${slotBorder} ${filled ? 70 : 30}%, transparent)`,
                background: filled ? 'var(--mn-surface-2)' : 'transparent',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                cursor: filled && result == null ? 'pointer' : 'default',
              }}
            >
              <span className="mn-hanzi" style={{ fontSize: 30, fontWeight: 400 }}>{filled ? tiles[tileIdx] : ''}</span>
            </button>
          );
        })}
      </div>

      {/* Tile rack */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
        {tiles.map((c, idx) => (
          <button
            key={idx}
            onClick={() => tapTile(idx)}
            disabled={used.has(idx) || result != null}
            style={{
              minWidth: 52, height: 52, padding: '0 12px', borderRadius: 12,
              background: 'var(--mn-surface-2)', border: '2px solid transparent',
              color: 'var(--mn-text)', opacity: used.has(idx) ? 0.28 : 1,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              cursor: used.has(idx) || result != null ? 'default' : 'pointer',
              transition: 'opacity 160ms ease',
            }}
          >
            <span className="mn-hanzi" style={{ fontSize: 28, fontWeight: 400 }}>{c}</span>
          </button>
        ))}
      </div>

      {result != null && (
        <div className="mn-enter" style={{ textAlign: 'center' }}>
          <button onClick={() => speak(word.hanzi)} className="mn-mono" aria-label="Play pronunciation"
            style={{ display: 'inline-flex', alignItems: 'center', color: 'var(--mn-text-2)', fontSize: 16, cursor: 'pointer' }}>
            {word.hanzi} · {word.pinyin}
          </button>
          <div className="mn-gloss" style={{ marginTop: 2 }}>{word.english}</div>
        </div>
      )}
      {result != null && <ContinueButton onClick={() => onDone(result)} />}
    </div>
  );
}

// Numbers & time dictation — hear a spoken number, time, date or price and type
// its normalized digit answer on an on-screen keypad. Audio-only prompt makes it
// a listening task; self-grades on an exact match → graded on listening. The item
// is generated once per word (Math.random kept out of render via useMemo).
function NumberTimeCard({ word, studiedIds, onDone }) {
  const item = useMemo(() => generateNumberTimeItem(word, studiedIds), [word.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const [input, setInput] = useState('');
  const [result, setResult] = useState(null); // null | true | false
  useAdvanceOnKey(result != null, () => onDone(result));

  // Hearing IS the task, so the audio is the prompt (not a spoiler): E/S replay
  // the generated Chinese; there's no isolated "word" to play.
  const audio = useCardAudio({
    sentence: item?.chineseText ? () => speakSentence(item.chineseText, { wait: true }) : null,
    slow: item?.chineseText ? () => speakSentence(item.chineseText, { rate: 0.6, wait: true }) : null,
    slowTarget: 'sentence',
  });
  const playedRef = useRef(false);
  useEffect(() => {
    if (!item || playedRef.current) return;
    playedRef.current = true;
    const t = setTimeout(() => audio.ref.current.playSentence?.(), 220);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [word.id]);

  // Separator keys the answer needs (: for a time, / for a date, . for a price) —
  // shown on the keypad only when the mask contains them.
  const sepKeys = useMemo(() => (item ? [...new Set([...item.display].filter(c => c !== '＿'))] : []), [item]);

  const typeChar = (ch) => {
    if (result != null || !item || input.length >= item.display.length) return;
    const next = input + ch;
    setInput(next);
    if (next.length === item.expected.length) setResult(next === item.expected); // auto-check at mask length
  };
  const backspace = () => { if (result == null) setInput(v => v.slice(0, -1)); };
  const check = () => { if (result == null && input.length) setResult(input === item.expected); };

  // Physical keyboard: digits + the item's separator keys type; Backspace deletes;
  // Enter checks. Post-grade, useAdvanceOnKey owns Enter (advance).
  useEffect(() => {
    const onKey = (e) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      if (result != null) return; // graded → Enter is advance (useAdvanceOnKey)
      if (e.key === 'Backspace') { e.preventDefault(); backspace(); return; }
      if (e.key === 'Enter') { e.preventDefault(); check(); return; }
      if (/^[0-9]$/.test(e.key) || sepKeys.includes(e.key)) { e.preventDefault(); typeChar(e.key); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const shown = item ? [...item.display].map((ch, i) => (i < input.length ? input[i] : ch)).join('') : '';
  const boxColor = result == null ? 'var(--mn-text)' : result ? 'var(--mn-success)' : 'var(--mn-danger)';
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', ...sepKeys, '0', '⌫'];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14 }}>
      <DrillHeading label="Numbers & time" color="var(--mn-skill-listening)"
        note="Type the number, time, date, price, year, age or temperature you hear" />
      <button
        onClick={audio.playSentence}
        aria-label="Play audio"
        className={audio.playing === 'sentence' ? 'mn-speaking' : undefined}
        style={{
          width: 96, height: 96, borderRadius: '50%',
          background: 'color-mix(in oklab, var(--mn-skill-listening) 14%, transparent)',
          color: 'var(--mn-skill-listening)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          transition: 'transform 160ms ease',
        }}
        onPointerDown={e => { e.currentTarget.style.transform = 'scale(0.96)'; }}
        onPointerUp={e => { e.currentTarget.style.transform = 'scale(1)'; }}
        onPointerLeave={e => { e.currentTarget.style.transform = 'scale(1)'; }}
      >
        <SpeakerGlyph size={40} />
      </button>
      <button
        onClick={audio.playSlow}
        className="mn-pill"
        style={{ background: 'color-mix(in oklab, var(--mn-skill-listening) 12%, transparent)',
                 color: 'var(--mn-skill-listening)' }}
      >
        Slow ½×
      </button>

      {/* Answer display — the mask filled with what's typed so far. */}
      <div className="mn-mono" style={{
        fontSize: 34, letterSpacing: 4, fontWeight: 600, color: boxColor,
        minHeight: 44, display: 'flex', alignItems: 'center',
      }}>
        {shown}
      </div>

      {result == null ? (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, width: '100%', maxWidth: 260 }}>
            {keys.map((k) => (
              <button
                key={k}
                onClick={() => (k === '⌫' ? backspace() : typeChar(k))}
                className="mn-mono"
                style={{
                  height: 48, borderRadius: 12, background: 'var(--mn-surface-2)',
                  border: '2px solid transparent', color: 'var(--mn-text)', fontSize: 20, fontWeight: 600,
                  cursor: 'pointer',
                  // The global button reset left-aligns text; centre the digit in its key.
                  display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center',
                }}
              >
                {k}
              </button>
            ))}
          </div>
          <button className="mn-cta" onClick={check} disabled={!input.length} style={{ opacity: input.length ? 1 : 0.5 }}>
            Check
          </button>
        </>
      ) : (
        <div className="mn-enter" style={{ textAlign: 'center' }}>
          <button onClick={audio.playSentence} className="mn-hanzi" aria-label="Play sentence"
            style={{ display: 'inline-flex', alignItems: 'center', fontSize: 30, fontWeight: 400, color: 'var(--mn-text)', cursor: 'pointer' }}>
            {item.chineseText}
          </button>
          <div className="mn-mono" style={{ marginTop: 6, fontSize: 18, fontWeight: 600, color: result ? 'var(--mn-success)' : 'var(--mn-danger)' }}>
            {item.expected}
          </div>
          {!result && (
            <div className="mn-caption" style={{ marginTop: 2, color: 'var(--mn-text-3)' }}>you typed {input || '—'}</div>
          )}
        </div>
      )}
      {result != null && <ContinueButton onClick={() => onDone(result)} />}
    </div>
  );
}

// Sentence builder — arrange shuffled word tiles into a correct sentence. Tapping
// a rack tile drops it in the next slot (and speaks that single word); tapping a
// placed tile pops it back. Grades the exact order on full placement → graded on
// reading. The sentence audio is NOT offered before solving (it would leak the
// order); a replay button appears only in the reveal.
function SentenceBuilderCard({ word, studiedIds, onDone }) {
  const built = useMemo(() => {
    const s = sentenceBuilderSample(word, studiedIds);
    if (!s) return null;
    const rack = s.tiles.map((tile, i) => ({ tile, id: i })).sort(() => Math.random() - 0.5);
    return { ...s, rack };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [word.id]);

  const [placed, setPlaced] = useState([]); // rack indices, in tap order
  const [graded, setGraded] = useState(null); // null | { correct, misplaced }
  useAdvanceOnKey(graded != null, () => onDone(graded.correct));
  const tileKeys = useTileKeys();

  if (!built) return <ReadingCard word={word} revealed studiedIds={studiedIds} />;
  const { rack, tiles: correctTiles, trailing, sample } = built;
  const used = new Set(placed);

  const place = (idx) => {
    if (graded != null || used.has(idx) || placed.length >= correctTiles.length) return;
    speak(rack[idx].tile); // speaking the single tile is a helpful, non-leaking aid
    const next = [...placed, idx];
    setPlaced(next);
    if (next.length === correctTiles.length) {
      setGraded(gradeSentenceBuilder(next.map(i => rack[i].tile), correctTiles));
    }
  };
  const popPlaced = (pos) => { if (graded == null) setPlaced(placed.filter((_, i) => i !== pos)); };
  tileKeys.current = {
    active: graded == null, tileCount: rack.length,
    place, popLast: () => popPlaced(placed.length - 1),
  };

  const slotBorder = graded == null ? 'var(--mn-text-3)' : graded.correct ? 'var(--mn-success)' : 'var(--mn-danger)';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
      <DrillHeading label="Sentence builder" color="var(--mn-skill-reading)"
        note="Tap the words in order to build the sentence" />
      <div className="mn-gloss" style={{ textAlign: 'center' }}>{sample.en}</div>

      {/* Answer slots — tap a filled slot to pop it back (while unsolved). */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, justifyContent: 'center' }}>
        {Array.from({ length: correctTiles.length }).map((_, pos) => {
          const tileIdx = placed[pos];
          const filled = tileIdx != null;
          return (
            <button
              key={pos}
              onClick={() => filled && popPlaced(pos)}
              disabled={!filled || graded != null}
              style={{
                minWidth: 48, height: 48, padding: '0 8px', borderRadius: 10,
                border: `2px solid color-mix(in oklab, ${slotBorder} ${filled ? 70 : 30}%, transparent)`,
                background: filled ? 'var(--mn-surface-2)' : 'transparent',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                cursor: filled && graded == null ? 'pointer' : 'default',
              }}
            >
              <span className="mn-hanzi" style={{ fontSize: 24, fontWeight: 400 }}>{filled ? rack[tileIdx].tile : ''}</span>
            </button>
          );
        })}
      </div>

      {/* Tile rack */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
        {rack.map((t, idx) => (
          <button
            key={idx}
            onClick={() => place(idx)}
            disabled={used.has(idx) || graded != null}
            style={{
              minWidth: 48, height: 48, padding: '0 12px', borderRadius: 10,
              background: 'var(--mn-surface-2)', border: '2px solid transparent',
              color: 'var(--mn-text)', opacity: used.has(idx) ? 0.28 : 1,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              cursor: used.has(idx) || graded != null ? 'default' : 'pointer',
              transition: 'opacity 160ms ease',
            }}
          >
            <span className="mn-hanzi" style={{ fontSize: 24, fontWeight: 400 }}>{t.tile}</span>
          </button>
        ))}
      </div>

      {graded != null && (
        <div className="mn-enter" style={{ textAlign: 'center', width: '100%' }}>
          <div className="mn-caption" style={{ color: graded.correct ? 'var(--mn-success)' : 'var(--mn-text-2)', marginBottom: 6 }}>
            {graded.correct ? 'Correct order' : 'One correct order:'}
          </div>
          <button onClick={() => speakSentence(sample.zh)} aria-label="Play sentence"
            className="mn-hanzi" style={{ display: 'inline-flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center',
              gap: 2, fontSize: 28, fontWeight: 400, color: 'var(--mn-text)', cursor: 'pointer' }}>
            {correctTiles.map((t, i) => (
              <span key={i} style={{ color: graded.misplaced[i] ? 'var(--mn-danger)' : 'var(--mn-text)' }}>{t}</span>
            ))}
            <span>{trailing}</span>
          </button>
          <div className="mn-mono mn-caption" style={{ fontSize: 15, marginTop: 6 }}>{sample.py}</div>
          <div className="mn-gloss" style={{ marginTop: 2 }}>{sample.en}</div>
        </div>
      )}
      {graded != null && <ContinueButton onClick={() => onDone(graded.correct)} />}
    </div>
  );
}

// Sentence shadow — hear a whole sentence, repeat it aloud, then self-rate your
// speaking. Reveal+rate (not self-graded): the reveal shows the sentence + pinyin
// + English and a prominent "play original again" so the learner can compare
// before rating → graded on production. Mic capture is intentionally out of scope.
function SentenceShadowCard({ word, revealed, studiedIds = null }) {
  const sample = useMemo(() => sentenceShadowSample(word, studiedIds), [word.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const zh = sample?.zh;
  const audio = useCardAudio({
    word: () => speak(word.hanzi, { wait: true }),
    sentence: zh ? () => speakSentence(zh, { wait: true }) : null,
    slow: zh ? () => speakSentence(zh, { rate: 0.6, wait: true }) : null,
    slowTarget: 'sentence',
  });
  const playedRef = useRef(false);
  useEffect(() => {
    if (!zh || playedRef.current) return;
    playedRef.current = true;
    const t = setTimeout(() => audio.ref.current.playSentence?.(), 220);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zh]);

  if (!sample) return <ListeningCard word={word} revealed={revealed} />; // safety: shouldn't be picked
  const speakingSentence = audio.playing === 'sentence';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 18 }}>
      <DrillHeading label="Sentence shadow" color="var(--mn-skill-production)"
        note="Listen, repeat aloud, then rate yourself" />
      <button
        onClick={audio.playSentence}
        aria-label="Play sentence"
        className={speakingSentence ? 'mn-speaking' : undefined}
        style={{
          width: 132, height: 132, borderRadius: '50%',
          background: 'color-mix(in oklab, var(--mn-skill-production) 14%, transparent)',
          color: 'var(--mn-skill-production)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          transition: 'transform 160ms ease',
        }}
        onPointerDown={e => { e.currentTarget.style.transform = 'scale(0.96)'; }}
        onPointerUp={e => { e.currentTarget.style.transform = 'scale(1)'; }}
        onPointerLeave={e => { e.currentTarget.style.transform = 'scale(1)'; }}
      >
        <SpeakerGlyph size={56} />
      </button>
      {!revealed ? (
        <button
          onClick={audio.playSlow}
          className="mn-pill"
          style={{ background: 'color-mix(in oklab, var(--mn-skill-production) 12%, transparent)',
                   color: 'var(--mn-skill-production)' }}
        >
          Slow ½×
        </button>
      ) : (
        <div className="mn-enter" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, width: '100%' }}>
          <div className={`mn-hanzi${speakingSentence ? ' mn-speaking' : ''}`} style={{ fontSize: 32, lineHeight: 1.5, textAlign: 'center' }}>
            {sample.zh}
          </div>
          <div className="mn-mono mn-caption" style={{ fontSize: 15 }}>{sample.py}</div>
          <div className="mn-gloss">{sample.en}</div>
          <button
            onClick={audio.playSentence}
            className="mn-pill"
            style={{ marginTop: 4, display: 'inline-flex', alignItems: 'center', gap: 6,
              background: 'color-mix(in oklab, var(--mn-skill-production) 12%, transparent)',
              color: 'var(--mn-skill-production)' }}
          >
            <SpeakerGlyph size={14} /> Play original again
          </button>
        </div>
      )}
    </div>
  );
}

// Register — "which near-synonym fits this situation?". A curated context with a
// blank; the learner picks the word that belongs, then sees the correctness and a
// one-line explanation of the register/usage distinction. Self-grading MC (same
// idiom as Collocation) → graded on production.
function RegisterCard({ word, onDone }) {
  const built = useMemo(() => {
    const items = registerItemsFor(word);
    if (!items.length) return null;
    const item = items[Math.floor(Math.random() * items.length)];
    const options = item.options
      .map(hz => ({ hanzi: hz, py: vocab.find(v => v.hanzi === hz)?.pinyin || '', correct: hz === item.correctHanzi }))
      .sort(() => Math.random() - 0.5);
    return { item, options };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [word.id]);

  const { picked, choose, advance } = useGradedAdvance(onDone, built?.options);

  if (!built) return <RecallCard word={word} revealed />;
  const { item } = built;
  const [before, after] = item.context.split('＿＿');
  const pick = (i) => choose(i, built.options[i].correct);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
      <DrillHeading label="Register" color="var(--mn-skill-production)"
        note="Which word fits this situation?" />
      <div className="mn-hanzi" style={{ fontSize: 28, lineHeight: 1.6, textAlign: 'center' }}>
        {before}
        <span style={{ color: picked != null ? 'var(--mn-skill-production)' : 'var(--mn-text-3)', fontWeight: 500 }}>
          {picked != null ? item.correctHanzi : '＿＿'}
        </span>
        {after}
      </div>
      <div style={{ display: 'flex', gap: 10, width: '100%' }}>
        {built.options.map((opt, i) => {
          const showCorrect = picked != null && opt.correct;
          const showWrong = picked === i && !opt.correct;
          const border = showCorrect ? 'var(--mn-success)' : showWrong ? 'var(--mn-danger)' : 'transparent';
          const bg = showCorrect ? 'color-mix(in oklab, var(--mn-success) 14%, var(--mn-surface-2))'
                   : showWrong ? 'color-mix(in oklab, var(--mn-danger) 14%, var(--mn-surface-2))'
                   : 'var(--mn-surface-2)';
          return (
            <button
              key={opt.hanzi}
              onClick={() => pick(i)}
              disabled={picked != null}
              className={optFeedbackClass(showCorrect, showWrong)}
              style={{
                flex: 1, padding: '14px 12px', borderRadius: 14, background: bg,
                border: `2px solid ${border}`, color: 'var(--mn-text)',
                display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2,
                transition: 'border-color 200ms ease, background 200ms ease',
                cursor: picked != null ? 'default' : 'pointer',
              }}
            >
              <span className="mn-hanzi" style={{ fontSize: 26, fontWeight: 400 }}>{opt.hanzi}</span>
              {opt.py && <span className="mn-mono mn-caption">{opt.py}</span>}
            </button>
          );
        })}
      </div>
      {picked != null && (
        <div className="mn-enter mn-caption" style={{ textAlign: 'center', color: 'var(--mn-text-2)', lineHeight: 1.5 }}>
          {item.note}
        </div>
      )}
      {picked != null && <ContinueButton onClick={advance} />}
    </div>
  );
}

// Modes whose card self-grades via tap (multiple choice) — they own their own
// answer flow, so the runner shows no "Show answer"/rating footer and the
// keyboard reveal/rate keys are inert for them.
export const SELF_GRADED_MODES = new Set(['phonetics', 'antonym', 'synonym', 'measure-word', 'context', 'collocation', 'word-family', 'char-disc', 'char-pick', 'radical-spot', 'component-build', 'listen-choice', 'dictation', 'number-time', 'sentence-builder', 'register']);
// Tile-assembly drills: number keys place a tile, Backspace pops the last one
// (see useTileKeys). The rest of the self-grading drills are number-key MCs.
const TILE_MODES = new Set(['component-build', 'dictation', 'sentence-builder']);

// Audio-spoiler gate. On some cards the R (word) / E (example) / S (slow) audio
// would hand the learner the very answer they're meant to produce/recall — the
// spoken Chinese IS the hidden answer, or the example sentence contains it. On
// those, the audio keys AND their hint-bar chips must be suppressed until the
// answer is visible. Two shapes:
//   • reveal-gated — reveal+rate cards that hide the Chinese until `revealed`.
//     Pre-reveal the audio is a spoiler; post-reveal it's a legitimate replay
//     aid, so it comes back. (`production` shows only English; `recall-produce`
//     is "Say <English> in Chinese"; `cloze` blanks the target and E/S play the
//     sentence that contains it, R the isolated answer word.)
//   • always-gated — self-grading MC cards whose fallback audio (they register
//     none, so R/S fall back to speak(word.hanzi)) speaks the correct option and
//     which have NO post-reveal replay phase (they advance on tap). Gate the
//     whole card. (`collocation`: word.hanzi is the correct fill.)
// NOT gated: cards that already show the Chinese/pinyin (char-pick, char-disc,
// antonym, in-context…) or where hearing IS the task (listening/phonetics/…) —
// there the audio only voices what's already on screen, or is the exercise.
const AUDIO_REVEAL_GATED_MODES = new Set(['production', 'recall-produce', 'cloze']);
// register: the anchor word IS the correct option, so the R-key fallback
// speak(word.hanzi) would name the answer — and a self-graded card has no reveal
// phase to un-gate into. Gate throughout.
const AUDIO_ALWAYS_GATED_MODES = new Set(['collocation', 'register']);

// Single source of truth for BOTH the desktop key handler and the desktop hint
// bar, so the two can never drift: would firing R/E/S right now reveal the
// currently-hidden answer? Intro/teach cards show the full word, so audio is
// never a spoiler there.
export function audioRevealsAnswer(mode, revealed, isIntro) {
  if (isIntro) return false;
  if (AUDIO_ALWAYS_GATED_MODES.has(mode)) return true;
  if (AUDIO_REVEAL_GATED_MODES.has(mode)) return !revealed;
  return false;
}

// ── Hint-bar PRESENCE gates (companion to the audioRevealsAnswer SPOILER gate) ──
// The desktop shortcuts R (word), E (sentence) and S (slow) should only be
// advertised when the thing they act on is actually ON SCREEN right now. That's a
// different question from the spoiler gate above: a subject can be visible yet its
// audio still be a spoiler (cloze pre-reveal), and — the case these fix — a subject
// can be legitimately playable yet not yet drawn (a listening card hides its word
// until you reveal). A chip shows only when BOTH gates agree, and the desktop key
// handler consults the exact same helpers, so a hidden chip's key is always inert
// and the two can never drift (same contract as audioRevealsAnswer).
//
// These are derived purely from (mode, revealed, isIntro) on purpose: the on-screen
// truth must be read during render, and the alternative — reading the card's
// registered audio out of replayRef — is a ref that's still stale on the very render
// that flips `revealed`. Conservative by design: a mode we can't confidently place
// returns false (hide) rather than advertise a dead key. If a new drill genuinely
// shows its headword/sentence, add it to the right set below.

// Isolated headword hanzi visible right now.
//   • always shown  — the character/word is the standing prompt: recall,
//     char-meaning, reading (target highlighted in the stem), grammar, writing,
//     in-context, and the anchor-word MCs (opposites/synonym/measure-word,
//     word-family's anchor tile, char-disc's shown pinyin prompt).
//   • also always-on — a set of audio-prompt / self-grading MCs where the
//     subject is legitimately replayable THROUGHOUT and hearing it hands over
//     nothing hidden. These self-grade (no reveal phase, so `revealed` never
//     flips — ON_REVEAL would keep the key dead forever):
//       – phonetics    hearing IS the task; the card registers a bespoke replay
//                      so Q/W re-play the EXACT target voiced (maybe the tone-
//                      foil), never defaulting to the real word.
//       – listen-choice/dictation  the prompt word auto-plays on mount; Q is the
//                      standard "hear it again" (audio already heard → no new spoiler).
//       – word-family  the anchor word.hanzi is one of the visible option tiles.
//       – char-disc    the pinyin prompt is shown as text (and already tap-to-play),
//                      so replaying its audio reveals nothing beyond the prompt.
//   • shown on reveal — the card withholds the word until the learner checks:
//     recall-produce (English prompt), listening/listen-sentence (audio prompt),
//     production, cloze (blanked), radical-quiz (radical prompt; word named in the
//     reveal's "seen in …" line).
const WORD_ALWAYS_MODES = new Set(['recall', 'char-meaning', 'reading', 'grammar', 'writing', 'context', 'antonym', 'synonym', 'measure-word', 'word-family', 'char-disc', 'phonetics', 'listen-choice', 'dictation']);
const WORD_ON_REVEAL_MODES = new Set(['recall-produce', 'listening', 'listen-sentence', 'production', 'cloze', 'radical-quiz']);
// Word-always modes whose headword audio is MANUAL replay only (Q/W), never an
// auto-played prompt. word-family and char-disc show the word as an answer OPTION
// (the anchor tile / the correct look-alike), not a prompt to voice on mount:
// auto-speaking it would be unrequested audio AND a mild spoiler nudge (it points
// at a specific tile). They keep Q/W live but the generic mount auto-play skips
// them (see useAutoPlayCardAudio). Distinct from AUTO_SELF_VOICED_MODES, which
// skip auto-play because they voice their OWN bespoke prompt instead.
export const WORD_MANUAL_REPLAY_ONLY = new Set(['word-family', 'char-disc']);
export function wordOnScreen(mode, revealed, isIntro) {
  if (isIntro) return true;                       // teach card shows the full word
  if (WORD_ALWAYS_MODES.has(mode)) return true;
  if (WORD_ON_REVEAL_MODES.has(mode)) return !!revealed;
  return false; // conservative: audio-prompt / answer-is-the-word MCs show no headword
}

// Full example/context sentence visible right now. (The E chip AND-s this with
// `hasExample`, since a word may simply own no sentence.)
//   • always shown  — the sentence IS the stem: reading, cloze (blank filled in
//     place), in-context. Plus number-time, whose utterance is the audio prompt:
//     the generated number/time/price is the replay subject the whole card long
//     (the card auto-voices it and offers an on-screen speaker), and replaying
//     the thing you must transcribe is the intended affordance, not a spoiler.
//     Its TEXT only appears on reveal, but E/R act on the registered audio, not
//     the text — so it belongs in ALWAYS (and, being self-graded, ON_REVEAL would
//     never fire). See cardExampleSentence's number-time marker.
//   • shown on reveal — the sentence lands in the reveal block: recall,
//     recall-produce, listening, listen-sentence, grammar, sentence-shadow.
const SENTENCE_ALWAYS_MODES = new Set(['reading', 'cloze', 'context', 'number-time']);
const SENTENCE_ON_REVEAL_MODES = new Set(['recall', 'recall-produce', 'listening', 'listen-sentence', 'grammar', 'sentence-shadow']);
export function sentenceOnScreen(mode, revealed, isIntro) {
  if (isIntro) return !!revealed;                 // teach reveal carries the example
  if (SENTENCE_ALWAYS_MODES.has(mode)) return true;
  if (SENTENCE_ON_REVEAL_MODES.has(mode)) return !!revealed;
  return false;
}

// Which subject the card's own Slow (S) acts on — the mirror of each card's
// useCardAudio `slowTarget`, derived purely so the hint bar never has to read the
// (render-stale) replay ref. Sentence-subject drills slow the whole utterance;
// everything else (and any card that registers no audio, so S falls back to the
// headword at 0.6×) slows the word. When a card shows BOTH a word and a sentence
// and both are on screen, the runner splits Slow into two labelled keys: plain S
// slows this primary subject, ⇧S (Shift+S) slows the other one.
const SENTENCE_SLOW_MODES = new Set(['cloze', 'context', 'reading', 'listen-sentence', 'number-time', 'sentence-shadow']);
export function slowSubject(mode, isIntro) {
  if (isIntro) return 'word';
  return SENTENCE_SLOW_MODES.has(mode) ? 'sentence' : 'word';
}

// Drills whose CARD already auto-speaks its prompt on mount (their own playedRef:
// listening/dictation speak the word, sentence-listening/number-time/sentence-
// shadow speak the sentence, listen-choice speaks the word, phonetics plays its
// tone pair). The runner's generic auto-play (useAutoPlayCardAudio) skips these so
// nothing double-plays; each keeps owning its bespoke prompt.
const AUTO_SELF_VOICED_MODES = new Set(['listening', 'listen-sentence', 'listen-choice', 'phonetics', 'dictation', 'number-time', 'sentence-shadow']);

// Single source of truth: which SRS skill track a card mode rates. Used by both
// the click path (rate) and the desktop keyboard path so they can never diverge.
function modeToSkill(mode) {
  if (mode === 'listening' || mode === 'listen-sentence' || mode === 'listen-choice' || mode === 'dictation' || mode === 'number-time') return 'listening';
  if (mode === 'reading' || mode === 'antonym' || mode === 'synonym' || mode === 'cloze' || mode === 'context' || mode === 'word-family' || mode === 'char-disc' || mode === 'grammar' || mode === 'sentence-builder') return 'reading';
  if (mode === 'phonetics') return 'phonetics';
  if (mode === 'writing' || mode === 'radical-quiz' || mode === 'char-pick' || mode === 'radical-spot' || mode === 'component-build') return 'writing';
  if (mode === 'production' || mode === 'collocation' || mode === 'sentence-shadow' || mode === 'register') return 'production';
  // char-meaning and recall-produce grade 'recall' — fall through to default.
  return 'recall';
}

// Admin-only audio-flagging control (owner account only). Lives in the study top
// bar as a small ⚑ button; opening it lists the current card's audios — the
// headword and, when present, the example sentence — each with a play button and
// a flag/unflag toggle. Flags persist to localStorage + the `audioFlags`
// Firestore collection so missing/wrong pronunciations can be re-recorded later.
// A footer shows the running total and copies the whole list as JSON.
function AdminAudioFlag({ user, word, sample }) {
  const [open, setOpen] = useState(false);
  const [, force] = useState(0);   // bump to re-read flag state after a toggle
  const [copied, setCopied] = useState(false);
  if (!isAudioAdmin(user)) return null;

  const rows = [
    { kind: 'word', text: word.hanzi, pinyin: word.pinyin, label: word.hanzi,
      play: () => speak(word.hanzi),
      entry: { kind: 'word', text: word.hanzi, pinyin: word.pinyin, wordId: word.id, hanzi: word.hanzi, english: word.english } },
    ...(sample?.zh ? [{ kind: 'sentence', text: sample.zh, pinyin: sample.py, label: sample.zh,
      play: () => speakSentence(sample.zh),
      entry: { kind: 'sentence', text: sample.zh, pinyin: sample.py, wordId: word.id, hanzi: word.hanzi, english: sample.en } }] : []),
  ];
  const total = flagList().length;

  const toggle = (row) => { toggleFlag(row.entry, user); force(n => n + 1); };
  const copyAll = () => {
    try {
      navigator.clipboard?.writeText(JSON.stringify(flagList(), null, 2));
      setCopied(true); setTimeout(() => setCopied(false), 1400);
    } catch { /* ignore */ }
  };

  return (
    <div style={{ position: 'relative' }}>
      <button
        onClick={() => setOpen(o => !o)}
        aria-label="Flag audio for re-recording"
        className="mn-pill"
        style={{ display: 'inline-flex', alignItems: 'center', gap: 5,
          color: total ? 'var(--mn-warn, #d08700)' : 'var(--mn-text-3)' }}
      >
        ⚑{total ? ` ${total}` : ''}
      </button>
      {open && (
        <div className="mn-card-lg" style={{
          position: 'absolute', top: 'calc(100% + 8px)', right: 0, zIndex: 50,
          width: 300, padding: 14, textAlign: 'left',
          boxShadow: '0 12px 40px rgba(0,0,0,0.28)',
        }}>
          <div className="mn-eyebrow" style={{ marginBottom: 10 }}>Flag audio to re-record</div>
          {rows.map((row) => {
            const flagged = isFlagged(row.kind, row.text);
            return (
              <div key={row.kind} style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                <button onClick={row.play} aria-label={`Play ${row.kind}`} className="mn-pill"
                  style={{ flexShrink: 0, padding: '6px 8px', color: 'var(--mn-text-2)' }}>
                  <SpeakerGlyph size={14} />
                </button>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="mn-hanzi" style={{ fontSize: 16, lineHeight: 1.2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{row.label}</div>
                  <div className="mn-mono" style={{ fontSize: 11, color: 'var(--mn-text-3)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{row.kind} · {row.pinyin}</div>
                </div>
                <button onClick={() => toggle(row)} className="mn-pill"
                  style={{ flexShrink: 0, fontWeight: 600,
                    background: flagged ? 'color-mix(in oklab, var(--mn-warn, #d08700) 18%, transparent)' : undefined,
                    color: flagged ? 'var(--mn-warn, #d08700)' : 'var(--mn-text-2)' }}>
                  {flagged ? '⚑ Flagged' : 'Flag'}
                </button>
              </div>
            );
          })}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            marginTop: 6, paddingTop: 10, borderTop: '0.5px solid color-mix(in oklab, var(--mn-text) 12%, transparent)' }}>
            <span className="mn-caption" style={{ color: 'var(--mn-text-3)' }}>{total} flagged total</span>
            <button onClick={copyAll} className="mn-pill" style={{ color: 'var(--mn-text-2)' }}>
              {copied ? 'Copied ✓' : 'Copy JSON'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function Study({ snapshot, onExit, onAgain = null, isDesktop, focusSkill, weakOnly = false, refreshOnly = false, wordId = null, focusDrill = null, user = null }) {
  // Freeze the session's inputs at mount. The parent re-pushes `snapshot` (a new
  // object with a fresh srsMap reference) whenever the save changes — and that
  // happens DURING a session: markSeen/rateWord auto-sync to the cloud, the
  // entitlement Firestore listener calls refresh(), and a second tab fires a
  // `storage` event. If the pool reacted to those, pickPool would re-run with
  // fresh Math.random() and the word at the current index would silently change
  // — the card appearing to advance with no input (the "moves to next on its
  // own" bug). The pool, like introducedAtStart, must be derived ONCE from the
  // session-start snapshot and stay fixed for the whole session.
  const sessionSnapshot = useRef(snapshot);
  const startSnapshot = sessionSnapshot.current;
  // Studied-word set frozen from the session snapshot — drives the reading /
  // listen-sentence comprehensible-input preference. Stable for the session, so
  // a card's sentence choice can't shift under the learner mid-session.
  const studiedIds = useMemo(
    () => buildStudiedIdSet(startSnapshot.srsMap || {}),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );
  const pool = useMemo(
    () => pickPool(startSnapshot.hsk, startSnapshot.srsMap, getSessionLength(), focusSkill, weakOnly, wordId, focusDrill, refreshOnly),
    // startSnapshot is captured once at mount, so this resolves to a stable pool
    // for the session's lifetime. focus/weak/word are fixed per Study mount too.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );
  const [idx, setIdx] = useState(0);
  const [revealed, setRevealed] = useState(false);
  // Words TAUGHT during this session (their teach card already shown + advanced).
  // introducedAtStart is frozen at mount, so a word that's "seen" via tale reading
  // (lastSeen>0) but never taught (introduced!==true) stays outside it for the
  // whole session. Without this set, EVERY card for such a word would render as an
  // ungraded teach card — all 3-4 modes of a single-word "Study this word" session,
  // or a word that appears more than once in a multi-word session. Recording the id
  // the moment its teach card advances makes only the FIRST encounter a teach card;
  // subsequent cards for the same word grade normally. A ref suffices: every advance
  // also calls setIdx, which re-renders and re-reads this for the next card.
  const locallyTaught = useRef(new Set());
  // The drill the current card belongs to, when it's freshly unlocked and not
  // yet practised — drives a one-time celebratory "New" banner. Captured per
  // card so it persists across reveals; practising it spends the novelty.
  const [newDrill, setNewDrill] = useState(null);
  const statsRef = useRef({ recall: 0, reading: 0, listening: 0, phonetics: 0, writing: 0, production: 0, correct: 0 });
  // Current card's registered audio for the Q (word) / W (slow word) / E
  // (sentence) / R (slow sentence) keys; a card sets { word, sentence, slow,
  // slowTarget } via CardReplayContext (through useCardAudio), else Q/W fall back
  // to the headword and E/R no-op when there's no example.
  const replayRef = useRef(null);

  // Which hint-bar chip is mid-press, for the brief scale/highlight tap feedback.
  // A string id ('space' | 'enter' | 'backspace' | 'esc' | 'q' | 'w' | 'e' | 'r'
  // | a digit) set on keydown and auto-cleared ~140 ms later, so the
  // on-screen key visibly reacts to the physical press. Stored as state (drives a
  // re-render); the clearing timer lives in a ref so it survives re-renders.
  const [pressedKey, setPressedKey] = useState(null);
  const pressTimer = useRef(null);
  const flashKey = useCallback((id) => {
    setPressedKey(id);
    clearTimeout(pressTimer.current);
    pressTimer.current = setTimeout(() => setPressedKey(null), 140);
  }, []);
  useEffect(() => () => clearTimeout(pressTimer.current), []);

  useEffect(() => { setRevealed(false); }, [idx]);

  // Words already TAUGHT (introduced in study) before this session began. Keyed on
  // the `introduced` flag, NOT lastSeen — a word can be "seen" via tale reading
  // (lastSeen>0) yet never taught, and such a word must still get its first-encounter
  // teach card on its first drill. The flag is set only by the study teach-card path
  // (markSeen / advanceIntro); existing users are backfilled at load (saveLoad v10).
  // Captured from the session-start snapshot so a word's "first encounter" status
  // stays fixed for the whole session even as markSeen() writes it through.
  const introducedAtStart = useMemo(() => {
    const set = new Set();
    for (const [id, e] of Object.entries(startSnapshot.srsMap || {})) {
      if (e && e.introduced === true) set.add(id);
    }
    return set;
    // Frozen at mount (startSnapshot), so a word's first-encounter status can't
    // flip mid-session when the parent re-pushes the snapshot.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Mark a word taught the instant its teach card is shown — seen + introduced, not
  // graded. Fires for any word not yet introduced in study (including tale-seen
  // words getting their first drill). markSeen stamps `introduced` and is idempotent,
  // and isIntro is fixed from session start, so this never churns the schedule or the
  // daily counters.
  useEffect(() => {
    const c = pool[idx];
    if (c && !introducedAtStart.has(c.word.id)) seedTeachSkills(c.word);
  }, [idx, pool, introducedAtStart]);

  // Detect when the card we're about to show is a newly-unlocked drill the
  // learner earned. Show the banner and immediately mark it practised so the
  // thrill fires once (and the picker badge clears).
  useEffect(() => {
    const m = pool[idx]?.mode;
    const d = m ? getDrillByMode(m) : null;
    if (d && isDrillNew(d.id)) {
      setNewDrill(d);
      markDrillPractised(d.id);
    } else {
      setNewDrill(null);
    }
  }, [idx, pool]);

  // Auto-play the relevant audio for the COMMITTED card — once on the front
  // (mount) and again when the answer is revealed — driven by the SAME per-mode
  // gates as the Q/E keys so the two can never disagree:
  //   • never when the audio would hand over a hidden answer (audioRevealsAnswer),
  //   • never for a subject that isn't on screen right now (word/sentenceOnScreen),
  //   • never a second time on reveal for a subject already voiced on the front.
  // The primary subject is slowSubject() (word for recall/recognition, sentence
  // for reading/cloze/context…). Bespoke audio-prompt drills (listening family,
  // phonetics, dictation, sentence-shadow) speak their own prompt, so they're
  // excluded here to avoid double-play. Plays through the card's registered audio
  // (replayRef, fresh by the time the timer fires) with a speak()/speakSentence()
  // fallback — identical to the keyboard path. The short delay lets CardSwap
  // settle AND makes a fast advance cancel the pending play (only the card you
  // land on speaks); speak()/speakSentence() also claim exclusive playback, so a
  // stale play can never stack. No global mute setting exists to gate on yet.
  useEffect(() => {
    if (idx >= pool.length) return undefined;
    const card = pool[idx];
    const mode = card?.mode;
    const w = card?.word;
    if (!w || AUTO_SELF_VOICED_MODES.has(mode)) return undefined;
    const isIntroCard = !introducedAtStart.has(w.id) && !locallyTaught.current.has(w.id);
    // Manual-replay-only word drills (word-family, char-disc) keep Q/W live but
    // must NOT auto-voice their headword on mount — it's an answer option, not a
    // prompt. Their first-encounter card is a teach card (IntroCard), which SHOULD
    // still voice the new word, so exempt intro cards from this skip.
    if (!isIntroCard && WORD_MANUAL_REPLAY_ONLY.has(mode)) return undefined;
    if (audioRevealsAnswer(mode, revealed, isIntroCard)) return undefined;

    const subject = slowSubject(mode, isIntroCard); // 'word' | 'sentence' — the card's primary subject
    const sample = cardExampleSentence(w, mode, isIntroCard);
    const onNow = subject === 'sentence'
      ? (sentenceOnScreen(mode, revealed, isIntroCard) && !!sample?.zh)
      : wordOnScreen(mode, revealed, isIntroCard);
    if (!onNow) return undefined;
    if (revealed) {
      // Was this subject already visible (and thus voiced) on the front? If so,
      // don't replay it on reveal — only newly-revealed audio (the answer word in
      // recall-produce/production, the filled sentence in cloze) plays on the back.
      const wasVoicedOnFront = !audioRevealsAnswer(mode, false, isIntroCard) && (subject === 'sentence'
        ? (sentenceOnScreen(mode, false, isIntroCard) && !!sample?.zh)
        : wordOnScreen(mode, false, isIntroCard));
      if (wasVoicedOnFront) return undefined;
    }

    const t = setTimeout(() => {
      const audio = replayRef.current;
      if (subject === 'sentence') {
        if (audio?.sentence) audio.sentence();
        else if (sample?.zh) speakSentence(sample.zh, { wait: true });
      } else if (audio?.word) audio.word();
      else speak(w.hanzi, { wait: true });
    }, 180);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idx, revealed]);

  // Desktop keyboard shortcuts. Space → reveal; 1-4 → rate; R → word, E →
  // example sentence, S → slow (⇧S → the other subject on a both-subjects card);
  // Esc → exit.
  useEffect(() => {
    if (!isDesktop) return;
    const onKey = (e) => {
      const t = e.target;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      if (e.repeat) return; // one action per physical tap — ignore key auto-repeat
      // Never hijack browser/OS chords (Cmd/Ctrl+R reload, etc.) — the audio
      // keys are bare letters only. Shift is allowed: it's the ⇧S slow chord.
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      // Brief press feedback on the matching hint chip — cosmetic, so it runs for
      // every branch (intro / self-graded / tile / standard) before any action.
      // A key with no visible chip sets an id no <Kbd active> listens for, so
      // nothing animates; the action logic below is the real visibility gate.
      const fk = e.key;
      if (fk === 'Escape') flashKey('esc');
      else if (fk === ' ') flashKey('space');
      else if (fk === 'Enter') flashKey('enter');
      else if (fk === 'Backspace') flashKey('backspace');
      else if (/^[1-9]$/.test(fk)) flashKey(fk);
      else if (fk === 'q' || fk === 'Q') flashKey('q');
      else if (fk === 'w' || fk === 'W') flashKey('w');
      else if (fk === 'e' || fk === 'E') flashKey('e');
      else if (fk === 'r' || fk === 'R') flashKey('r');
      if (e.key === 'Escape') { e.preventDefault(); onExit?.(); return; }
      if (idx >= pool.length) return;
      const card = pool[idx];
      const mode = card?.mode;
      const audio = replayRef.current;
      // Same intro test the reveal/rate path uses below — a teach card shows the
      // full word, so audio is never a spoiler there.
      const isIntroCard = !introducedAtStart.has(card.word.id) && !locallyTaught.current.has(card.word.id);
      // Four deconflated audio keys, one per action: Q plays the WORD, W slows
      // the word, E plays the card's EXAMPLE sentence, R slows the sentence. Each
      // fires ONLY when its subject is both un-spoiled (audioRevealsAnswer) AND on
      // screen (wordOnScreen / sentenceOnScreen) — the exact gates the hint-bar
      // chips use, so a hidden chip's key is always inert and the two can't drift.
      // Cards register audio via useCardAudio; the runner falls back to the
      // headword / the on-screen sentence when a subject isn't registered, and
      // synthesises the slow variant (0.6×) when the card's Slow covers the other
      // subject.
      if (!audioRevealsAnswer(mode, revealed, isIntroCard)) {
        const wordShown = wordOnScreen(mode, revealed, isIntroCard);
        const sentShown = sentenceOnScreen(mode, revealed, isIntroCard);
        const primary = slowSubject(mode, isIntroCard); // 'word' | 'sentence' — subject the card's registered Slow covers
        const sample = cardExampleSentence(card.word, mode, isIntroCard);
        const slowWord = () => {
          if (audio?.slow && primary === 'word') audio.slow();
          else speak(card.word.hanzi, { rate: 0.6, wait: true });
        };
        const slowSentence = () => {
          if (audio?.slow && primary === 'sentence') audio.slow();
          else if (sample?.zh) speakSentence(sample.zh, { rate: 0.6, wait: true });
        };
        const k = e.key.toLowerCase();
        if (k === 'q' && wordShown) {
          e.preventDefault();
          if (audio?.word) audio.word();
          else speak(card.word.hanzi, { wait: true });
          return;
        }
        if (k === 'w' && wordShown) { e.preventDefault(); slowWord(); return; }
        if (k === 'e' && sentShown && sample) {
          e.preventDefault();
          if (audio?.sentence) audio.sentence();
          else if (sample.zh) speakSentence(sample.zh, { wait: true });
          return;
        }
        if (k === 'r' && sentShown && sample) { e.preventDefault(); slowSentence(); return; }
      }
      // Teach card (first encounter): Space reveals, then Space/Enter continues.
      // No 1-4 rating — there's nothing to grade. markSeen already filed it away.
      // Combined gate: a word taught earlier THIS session (locallyTaught) is no
      // longer an intro even though introducedAtStart is frozen — so its later
      // cards grade like any other (fixes multi-teach-card for tale-seen words).
      if (!introducedAtStart.has(card.word.id) && !locallyTaught.current.has(card.word.id)) {
        if (!revealed && e.key === ' ') { e.preventDefault(); setRevealed(true); return; }
        if (revealed && (e.key === ' ' || e.key === 'Enter')) {
          e.preventDefault();
          // Persist the new word now, not just on mount — quitting mid-round
          // must not lose it. markSeen is idempotent so a double-call is safe.
          seedTeachSkills(card.word);
          // Remember it's now taught so its remaining cards this session grade.
          locallyTaught.current.add(card.word.id);
          statsRef.current.introduced = (statsRef.current.introduced || 0) + 1;
          // Reset reveal SYNCHRONOUSLY with the advance so the next card never
          // renders for a frame carrying this card's revealed UI (answer flash).
          setRevealed(false);
          setIdx(i => i + 1);
        }
        return;
      }
      // Phonetics & antonym cards self-grade via tap — no reveal/rate keys
      if (SELF_GRADED_MODES.has(mode)) return;
      if (e.key === ' ') {
        if (!revealed) { e.preventDefault(); setRevealed(true); }
        return;
      }
      if (revealed && ['1', '2', '3', '4'].includes(e.key)) {
        e.preventDefault();
        const key = RATINGS[parseInt(e.key, 10) - 1]?.key;
        if (key) {
          const skill = modeToSkill(mode);
          try { rateWord(card.word.id, skill, key); } catch { /* non-fatal: keep advancing */ }
          statsRef.current[skill] = (statsRef.current[skill] || 0) + 1;
          if (key === 'good' || key === 'easy') statsRef.current.correct += 1;
          // Reset reveal synchronously with the advance (no cross-card answer flash).
          setRevealed(false);
          setIdx(i => i + 1);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isDesktop, idx, revealed, pool, onExit, introducedAtStart, flashKey]);

  if (!pool.length) {
    // A focused drill with an empty pool means its data isn't ready for this
    // learner yet — not "no words at all". Numbers & time is the concrete case:
    // it needs the number words studied before it can dictate one, so say so
    // rather than falling through to the generic "pick an HSK level" copy.
    const isNumberTime = focusDrill === 'number-time';
    return (
      <div className="mn-enter" style={{ padding: 40, textAlign: 'center' }}>
        <div style={{ fontSize: 48, marginBottom: 12 }}>{isNumberTime ? '数' : (weakOnly || refreshOnly) ? '✓' : '字'}</div>
        <div className="mn-title-2" style={{ marginBottom: 8 }}>
          {isNumberTime ? 'Not ready yet' : refreshOnly ? 'Nothing to refresh' : weakOnly ? 'No words need work' : 'No words to study yet'}
        </div>
        <div className="mn-body" style={{ color: 'var(--mn-text-2)', marginBottom: 24 }}>
          {isNumberTime
            ? 'Study the number words (一, 二, 三…) first — this drill builds on them.'
            : refreshOnly
            ? 'Nothing has slipped right now — keep it up.'
            : weakOnly
            ? 'Nothing is struggling right now — keep it up.'
            : 'Pick at least one HSK level to start.'}
        </div>
        <button className="mn-cta" onClick={onExit}>Back</button>
      </div>
    );
  }

  if (idx >= pool.length) {
    return <Results stats={statsRef.current} onExit={onExit} onAgain={onAgain} />;
  }

  const card = pool[idx];
  const word = card.word;
  const mode = card.mode;
  // First-ever encounter → teach card, no grading (see IntroCard). A word is an
  // intro only if it was neither taught before this session (introducedAtStart,
  // frozen at mount) NOR taught earlier IN this session (locallyTaught). The latter
  // is what stops a tale-seen word — outside introducedAtStart all session — from
  // re-showing a teach card on each of its cards; after its first teach card
  // advances, the rest grade normally.
  const isIntro = !introducedAtStart.has(word.id) && !locallyTaught.current.has(word.id);
  // For an intro card: has the learner already met a DIFFERENT sense of this same
  // character? If so the teach card frames it as a new meaning, anchored to the
  // one they know. Read from the frozen start snapshot so it stays stable mid-session.
  const priorMeaning = isIntro ? priorMeaningOf(word, startSnapshot.srsMap) : null;
  // Does this card show a playable example sentence? Drives the contextual
  // "E play sentence" desktop hint — same source the card's E key draws from.
  const hasExample = !!cardExampleSentence(word, mode, isIntro);

  // Desktop hint-bar audio chips: the four keys are Q (word) / W (slow word) /
  // E (sentence) / R (slow sentence). Word chips (Q, W) show when the headword is
  // un-spoiled AND on screen; sentence chips (E, R) additionally need the card to
  // actually have an example. Same gates the key handler runs, so chip and key
  // stay in lock-step and a hidden chip's key is inert.
  const audioGated = audioRevealsAnswer(mode, revealed, isIntro);
  const showWord = !audioGated && wordOnScreen(mode, revealed, isIntro);        // Q + W
  const showSentence = !audioGated && sentenceOnScreen(mode, revealed, isIntro) && hasExample; // E + R
  // The 1…9 range chips flash on ANY digit (they stand for the whole row); the
  // 1-4 rate chips flash on their own exact digit.
  const digitFlash = pressedKey != null && /^[1-9]$/.test(pressedKey);

  const rate = (ratingKey, options) => {
    const skill = modeToSkill(mode);
    try { rateWord(word.id, skill, ratingKey, options); } catch (e) { console.warn('rate failed', e); }
    // Phonetics diagnosis: a missed listening/phonetics word may point at a weak
    // phonetic element — record a Tone Gym reinforce suggestion (surfaced on Home).
    // Pure ledger write; no SRS or UI effect here. See diagnoseWordComponents.
    if (ratingKey === 'again' && (mode === 'listening' || mode === 'phonetics')) {
      try { diagnoseWordComponents(word); } catch { /* ledger/storage unavailable */ }
    }
    statsRef.current[skill] = (statsRef.current[skill] || 0) + 1;
    if (ratingKey === 'good' || ratingKey === 'easy') statsRef.current.correct += 1;
    // Reset reveal SYNCHRONOUSLY with the advance so the next card can't render for
    // a frame still showing this card's revealed answer/grading UI (answer flash).
    setRevealed(false);
    setIdx(i => i + 1);
  };

  // Teach cards advance without a grade — the word is already in the Library
  // (markSeen on mount); we only tally it as introduced, never as graded/correct.
  const advanceIntro = () => {
    // Persist the new word now, not just on mount — quitting mid-round must not
    // lose it. markSeen is idempotent so a double-call is safe.
    seedTeachSkills(word);
    // Remember it's now taught so its remaining cards this session grade normally
    // (a tale-seen word stays outside introducedAtStart for the whole session).
    locallyTaught.current.add(word.id);
    statsRef.current.introduced = (statsRef.current.introduced || 0) + 1;
    // Reset reveal synchronously with the advance (no cross-card answer flash).
    setRevealed(false);
    setIdx(i => i + 1);
  };

  const modeInfo = isIntro
    ? { eyebrow: 'New word', tint: 'var(--mn-teach)' }
    : (MODE_LABEL[mode] || MODE_LABEL.recall);

  let cardBody;
  if (isIntro)                    cardBody = <IntroCard      key={word.id} word={word} revealed={revealed} prior={priorMeaning} srsMap={startSnapshot.srsMap} />;
  else if (mode === 'listening')  cardBody = <ListeningCard  key={word.id} word={word} revealed={revealed} />;
  else if (mode === 'listen-sentence') cardBody = <SentenceListeningCard key={word.id} word={word} revealed={revealed} studiedIds={studiedIds} />;
  else if (mode === 'listen-choice') cardBody = <ListenChoiceCard key={word.id} word={word} onDone={(ok) => rate(ok ? 'good' : 'again')} />;
  else if (mode === 'dictation') cardBody = <DictationCard key={word.id} word={word} onDone={(ok) => rate(ok ? 'good' : 'again')} />;
  else if (mode === 'reading')    cardBody = <ReadingCard    key={word.id} word={word} revealed={revealed} studiedIds={studiedIds} />;
  else if (mode === 'phonetics')  cardBody = <PhoneticsCard  key={word.id} word={word} onDone={(ok) => rate(ok ? 'good' : 'again')} />;
  else if (mode === 'antonym')    cardBody = <AntonymCard    key={word.id} word={word} onDone={(ok) => rate(ok ? 'good' : 'again')} />;
  else if (mode === 'synonym')    cardBody = <SynonymCard    key={word.id} word={word} onDone={(ok) => rate(ok ? 'good' : 'again')} />;
  else if (mode === 'measure-word') cardBody = <MeasureWordCard key={word.id} word={word} onDone={(ok) => rate(ok ? 'good' : 'again')} />;
  else if (mode === 'context')    cardBody = <InContextCard   key={word.id} word={word} onDone={(ok) => rate(ok ? 'good' : 'again')} />;
  else if (mode === 'collocation') cardBody = <CollocationCard key={word.id} word={word} onDone={(ok) => rate(ok ? 'good' : 'again')} />;
  else if (mode === 'word-family') cardBody = <WordFamilyCard  key={word.id} word={word} onDone={(ok) => rate(ok ? 'good' : 'again')} />;
  else if (mode === 'radical-quiz') cardBody = <RadicalRecallCard key={word.id} word={word} revealed={revealed} />;
  else if (mode === 'char-disc')  cardBody = <LookAlikesCard   key={word.id} word={word} onDone={(ok, opts) => rate(ok ? 'good' : 'again', opts)} />;
  else if (mode === 'char-pick')  cardBody = <PickCharacterCard key={word.id} word={word} onDone={(ok) => rate(ok ? 'good' : 'again')} />;
  else if (mode === 'radical-spot') cardBody = <SpotRadicalCard key={word.id} word={word} onDone={(ok) => rate(ok ? 'good' : 'again')} />;
  else if (mode === 'component-build') cardBody = <ComponentBuildCard key={word.id} word={word} onDone={(ok) => rate(ok ? 'good' : 'again')} />;
  else if (mode === 'grammar')    cardBody = <GrammarCard     key={word.id} word={word} revealed={revealed} />;
  else if (mode === 'number-time') cardBody = <NumberTimeCard key={word.id} word={word} studiedIds={studiedIds} onDone={(ok) => rate(ok ? 'good' : 'again')} />;
  else if (mode === 'sentence-builder') cardBody = <SentenceBuilderCard key={word.id} word={word} studiedIds={studiedIds} onDone={(ok) => rate(ok ? 'good' : 'again')} />;
  else if (mode === 'sentence-shadow') cardBody = <SentenceShadowCard key={word.id} word={word} revealed={revealed} studiedIds={studiedIds} />;
  else if (mode === 'register')   cardBody = <RegisterCard    key={word.id} word={word} onDone={(ok) => rate(ok ? 'good' : 'again')} />;
  else if (mode === 'writing')    cardBody = <WritingCard    key={word.id} word={word} revealed={revealed}
    related={seenWordsContaining([...(word.hanzi || '')][0], word, startSnapshot.srsMap)} />;
  else if (mode === 'production') cardBody = <ProductionCard key={word.id} word={word} revealed={revealed} onAutoGrade={rate} />;
  else if (mode === 'recall-produce') cardBody = <RecallProduceCard key={word.id} word={word} revealed={revealed} />;
  else if (mode === 'char-meaning') cardBody = <CharMeaningCard key={word.id} word={word} revealed={revealed} />;
  else if (mode === 'cloze')      cardBody = <ClozeCard      key={word.id} word={word} revealed={revealed} />;
  else                             cardBody = <RecallCard     key={word.id} word={word} revealed={revealed} />;

  return (
    <div
      className="mn-enter mn-stage"
      style={{ '--mn-stage-tint': modeInfo.tint }}
    >
      {/* Admin-only audio-flag control. It floats in the stage's top-right corner
          rather than living in the slim band, so it never disturbs the back /
          counter layout and its dropdown always paints above the card (it's only
          ever visible to audio admins). `.mn-stage` is position:relative, so this
          anchors to the corner; a high z-index clears the card region. */}
      <div style={{ position: 'absolute', top: 8, right: 12, zIndex: 60 }}>
        <AdminAudioFlag user={user} word={word} sample={(sentences[word.id] || sentences[word.hanzi] || [])[0]} />
      </div>
      {/* Extremely minimal session band: the progress hairline is the dominant
          element, with one slim row above it — a bare ‹ back glyph (generous
          invisible hit area) and a tiny quiet counter. No Exit pill, no HelpTip:
          this reclaims vertical space so more cards clear the viewport without
          scrolling. The row is squeezed as tight as the glyph/counter allow —
          minimal vertical padding and a modest glyph — so the band costs only a
          few px above the hairline. flex:0 0 auto so the layout never stretches
          or scrolls the band away. */}
      <div style={{ flex: '0 0 auto' }}>
        <div style={{
          display: 'flex', alignItems: 'center',
          padding: isDesktop ? '2px 20px 2px' : '1px 12px 1px',
          maxWidth: 720, width: '100%', margin: '0 auto', minHeight: 18,
        }}>
          <div style={{ flex: 1, display: 'flex', justifyContent: 'flex-start' }}>
            <button
              onClick={onExit}
              aria-label="Exit session"
              style={{
                display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                background: 'none', border: 'none', cursor: 'pointer',
                color: 'var(--mn-text-3)', fontSize: 19, lineHeight: 1,
                padding: 11, margin: -11,   // ≥40px hit area, but only ~19px of layout height
              }}
            >
              ‹
            </button>
          </div>
          <span className="mn-mono mn-caption" style={{ color: 'var(--mn-text-3)', fontSize: 12, lineHeight: 1 }}>
            {idx + 1}/{pool.length}
          </span>
          {/* Right slot mirrors the back glyph so the counter stays centred; the
              audio flag lives in the floating top-right control, not here. */}
          <div style={{ flex: 1 }} />
        </div>

        {/* Progress hairline — the dominant element of the band */}
        <div style={{ height: 3, background: 'color-mix(in oklab, var(--mn-text) 8%, transparent)', margin: '0 auto', maxWidth: 720, width: 'calc(100% - 40px)', borderRadius: 999 }}>
          <div className="mn-ink-fill" style={{
            position: 'relative',
            height: 3, background: modeInfo.tint,
            width: `${((idx + 1) / pool.length) * 100}%`,
            borderRadius: 999, transition: 'width 320ms cubic-bezier(.2,.7,.2,1), background 320ms ease',
          }} />
        </div>
      </div>

      {/* Newly-unlocked drill — a celebratory banner so reaching a drill you
          earned feels like a reward, not just another card. Shows once, then the
          novelty is spent. */}
      {newDrill && (
        <div className="mn-fade-up" style={{ display: 'flex', justifyContent: 'center', padding: '4px 20px 0' }}>
          <div style={{
            display: 'inline-flex', alignItems: 'center', gap: 9,
            maxWidth: 480, padding: '8px 16px', borderRadius: 999,
            background: `color-mix(in oklab, ${modeInfo.tint} 16%, var(--mn-surface))`,
            border: `0.5px solid color-mix(in oklab, ${modeInfo.tint} 40%, transparent)`,
          }}>
            <span className="mn-hanzi" style={{ fontSize: 18, color: modeInfo.tint }}>{newDrill.glyph}</span>
            <span style={{ fontSize: 13, fontWeight: 600 }}>
              <span style={{ color: modeInfo.tint }}>New drill unlocked · </span>
              {newDrill.label}
            </span>
          </div>
        </div>
      )}

      {/* Card — anchored toward the upper third (optical centre) via the
          .mn-stage-card region. The tail spacer sits AFTER the footer so the
          card+actions stay a coherent unit near the top and the leftover
          tall-viewport room falls below them, not between. */}
      <div className="mn-stage-card">
        {/* Denser card padding on mobile reclaims ~24px of vertical space so more
            cards clear the viewport without scrolling; desktop keeps its airier
            40/28 rhythm. CardSwap owns the per-advance transition: keyed on `idx`,
            it fades the outgoing card OUT then the incoming card IN (see its
            comment) — a reveal within a card leaves `idx` unchanged, so the flip
            is never interrupted. */}
        <CardSwap swapKey={idx} className="mn-card-lg" style={{
          padding: isDesktop ? '40px 24px 28px' : '24px 18px 20px', width: '100%', maxWidth: 480, textAlign: 'center',
        }}>
          <CardReplayContext.Provider value={replayRef}>
            {cardBody}
          </CardReplayContext.Provider>
        </CardSwap>
      </div>

      {/* Action footer — phonetics grades itself via tap */}
      <div style={{ flex: '0 0 auto', padding: isDesktop ? '0 20px 28px' : '0 20px 16px', minHeight: isDesktop ? 64 : 56, maxWidth: 560, width: '100%', margin: '0 auto' }}>
        {isIntro ? (
          !revealed ? (
            <button className="mn-cta" onClick={() => setRevealed(true)}>Show meaning</button>
          ) : (
            <ContinueButton onClick={advanceIntro} />
          )
        ) : SELF_GRADED_MODES.has(mode) ? null : !revealed ? (
          <button className="mn-cta" onClick={() => setRevealed(true)}>Show answer</button>
        ) : (
          <>
            {/* Quiet context line — names the dimension being rated for THIS card's
                mode, so interleaved Smart Mix never leaves the learner guessing what
                Again/Hard/Good/Easy is assessing. Reveal+rate state only (this whole
                branch is gated on !isIntro && !SELF_GRADED && revealed). */}
            <div style={{
              textAlign: 'center', color: 'var(--mn-text-2)', fontSize: 14, fontWeight: 600,
              lineHeight: 1.25, margin: '0 0 10px',
            }}>
              {(() => {
                // Tint the WHOLE dimension phrase (e.g. "understand by ear") in
                // the card's mode colour; the "How well did you …?" scaffolding
                // stays quiet. The phrase comes from the structured parts map
                // (key + post, single source of truth with its tests) rather
                // than string-parsing the prompt.
                const { pre, key, post } = ratingQuestionParts(mode);
                const tail = post.endsWith('?') ? post.slice(0, -1) : post;
                return (
                  <>
                    {pre}
                    <span style={{ color: modeInfo.tint }}>{key}{tail}</span>
                    {post.endsWith('?') ? '?' : ''}
                  </>
                );
              })()}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
              {RATINGS.map(r => (
              <button
                key={r.key}
                className="mn-cta mn-cta-tonal"
                onClick={() => rate(r.key)}
                style={{ flexDirection: 'column', height: 64, '--mn-rate': r.color, transition: 'transform 100ms ease' }}
                onPointerDown={e => { e.currentTarget.style.transform = 'scale(0.96)'; }}
                onPointerUp={e => { e.currentTarget.style.transform = 'scale(1)'; }}
                onPointerLeave={e => { e.currentTarget.style.transform = 'scale(1)'; }}
              >
                <span style={{ color: r.color, fontSize: 14, fontWeight: 600 }}>{r.label}</span>
                <span className="mn-caption" style={{ marginTop: 2, color: 'var(--mn-text-3)' }}>{r.hint}</span>
              </button>
              ))}
            </div>
          </>
        )}
        {isDesktop && (
          <div className="mn-caption" style={{
            display: 'flex', justifyContent: 'center', gap: 18, marginTop: 12,
            fontSize: 12, color: 'var(--mn-text-3)', flexWrap: 'wrap',
          }}>
            {isIntro ? (
              // Space means DIFFERENT things by state — show only the live one, never
              // both at once: reveal before the flip, advance (Space/Enter) after.
              !revealed ? (
                <span><Kbd active={pressedKey === 'space'}>Space</Kbd> reveal</span>
              ) : (
                <span><Kbd active={pressedKey === 'space' || pressedKey === 'enter'}>Space</Kbd> next</span>
              )
            ) : TILE_MODES.has(mode) ? (
              <><span><Kbd active={digitFlash}>1</Kbd>…<Kbd active={digitFlash}>9</Kbd> place</span><span><Kbd active={pressedKey === 'backspace'}>Backspace</Kbd> undo</span><span><Kbd active={pressedKey === 'enter'}>Enter</Kbd> next</span></>
            ) : SELF_GRADED_MODES.has(mode) ? (
              <><span><Kbd active={digitFlash}>1</Kbd>…<Kbd active={digitFlash}>9</Kbd> choose</span><span><Kbd active={pressedKey === 'enter'}>Enter</Kbd> next</span></>
            ) : !revealed ? (
              // Standard card: Space reveals. After reveal Space does nothing (only
              // 1-4 rate), so the reveal chip is dropped — never a dead "Space reveal".
              <span><Kbd active={pressedKey === 'space'}>Space</Kbd> reveal</span>
            ) : (
              <span><Kbd active={pressedKey === '1'}>1</Kbd><Kbd active={pressedKey === '2'}>2</Kbd><Kbd active={pressedKey === '3'}>3</Kbd><Kbd active={pressedKey === '4'}>4</Kbd> rate</span>
            )}
            {/* Audio chips: each shows only when its subject is un-spoiled AND on
                screen (see the derived flags above), so Q/W/E/R never advertise a
                key that does nothing. Q word · W slow word · E sentence · R slow
                sentence. */}
            {showWord && <span><Kbd active={pressedKey === 'q'}>Q</Kbd> word</span>}
            {showWord && <span><Kbd active={pressedKey === 'w'}>W</Kbd> slow word</span>}
            {showSentence && <span><Kbd active={pressedKey === 'e'}>E</Kbd> sentence</span>}
            {showSentence && <span><Kbd active={pressedKey === 'r'}>R</Kbd> slow sentence</span>}
            <span><Kbd active={pressedKey === 'esc'}>Esc</Kbd> exit</span>
          </div>
        )}
      </div>

      {/* Tail spacer — claims leftover tall-viewport room below the card group
          so the card anchors to the upper third instead of dead-centre. */}
      <div className="mn-stage-tail" aria-hidden="true" />
    </div>
  );
}

// A hint-bar key cap. `active` = its shortcut is mid-press (the runner tracks the
// last-pressed key for ~140 ms): the cap dips to scale(0.9) with a brief tint and
// springs back, so the on-screen key visibly reacts to the physical tap. Under
// prefers-reduced-motion we drop the transform and keep only the tint flash.
const KBD_REDUCED_MOTION = typeof window !== 'undefined'
  && window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
function Kbd({ children, active = false }) {
  return (
    <kbd style={{
      display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
      minWidth: 18, height: 18, padding: '0 4px', marginRight: 4,
      borderRadius: 4,
      background: active
        ? 'color-mix(in oklab, var(--mn-tint) 42%, transparent)'
        : 'color-mix(in oklab, var(--mn-text) 10%, transparent)',
      fontFamily: 'var(--mn-font-mono)', fontSize: 11,
      color: active ? 'var(--mn-text)' : 'var(--mn-text-2)',
      // Springy return on release (scale climbs back past 1 slightly, then settles).
      transform: active && !KBD_REDUCED_MOTION ? 'scale(0.9)' : 'scale(1)',
      transition: KBD_REDUCED_MOTION
        ? 'background 120ms ease, color 120ms ease'
        : 'transform 140ms cubic-bezier(.2, 1.7, .5, 1), background 140ms ease, color 140ms ease',
      willChange: 'transform',
    }}>{children}</kbd>
  );
}
