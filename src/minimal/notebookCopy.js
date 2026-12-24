// Notebook Copy — timed “grab a pen” practice over known characters.
// Pure pool + timing helpers. The UI lives in NotebookCopy.jsx (Tone Gym-style
// standalone session). End-of-round self-check credits writing (+ soft reading).

import { CHAR_BY_GLYPH } from '../constants/charFrequency.js';
import { ALL_VOCAB, HANZI_TO_IDS, VOCAB_BY_ID } from '../constants/vocabData.js';
import { getComponentsForChar } from '../constants/radicals.js';
import sentences from '../example-sentences.json';
import { pickComprehensibleSentence, rerollSentenceVariety } from '../utils/srs.js';
import { isWordOnlyExample } from './redundantExample.js';
import { buildStatusMap } from './charLedger.js';
import { isStudied } from './data.js';

// Handwriting only practices glyphs already in Learning — never unknown/exposed
// discovery, and not “already solid” Learned (those stay on the map). Review
// Learning (quiz) is a separate Study path from Characters.
export const KNOWN_STATUSES = new Set(['learning']);
export const HANDWRITING_STATUSES = new Set(['learning']);

/** Pool weights — handwriting is Learning-only. */
export const STATUS_POOL_WEIGHT = { learning: 1 };

/** Display-time multipliers — fresher glyphs get more time. */
export const STATUS_TIME_FACTOR = { exposed: 1.35, learning: 1.0, learned: 0.85 };

// Tuned for *handwriting on paper* (look → copy strokes), not glance recognition.
// ~0.8–1s per stroke at normal; Slow stretches further + longer post-ink hold.
export const MS_PER_STROKE = 850;
export const BASE_MS = 1600;
export const HOLD_AFTER_MS = 2200;
export const MIN_ITEM_MS = 4000;
export const MAX_ITEM_MS = 36000;

/** Learner pace — stretches or compresses the display window. Default slow. */
export const PACE_FACTOR = {
  slow: 2.15,
  normal: 1,
  fast: 0.72,
};
export const PACE_KEYS = ['slow', 'normal', 'fast'];
export const PACE_LABEL = { slow: 'Slow', normal: 'Normal', fast: 'Fast' };
export const NOTEBOOK_PACE_KEY = 'hanzi_notebook_pace';

export function readNotebookPace() {
  try {
    const v = localStorage.getItem(NOTEBOOK_PACE_KEY);
    if (v && PACE_FACTOR[v] != null) return v;
  } catch { /* */ }
  return 'slow';
}

export function writeNotebookPace(pace) {
  if (PACE_FACTOR[pace] == null) return;
  try { localStorage.setItem(NOTEBOOK_PACE_KEY, pace); } catch { /* */ }
}

/** Apply learner pace to a base duration (and clamp). */
export function applyPace(durationMs, pace = 'normal') {
  const factor = PACE_FACTOR[pace] ?? 1;
  const floor = Math.round(MIN_ITEM_MS * (pace === 'fast' ? 0.7 : 0.9));
  const ceiling = Math.round(MAX_ITEM_MS * (pace === 'slow' ? 1.6 : 1.25));
  return Math.round(Math.min(ceiling, Math.max(floor, durationMs * factor)));
}

export function holdAfterMs(pace = 'normal') {
  const factor = PACE_FACTOR[pace] ?? 1;
  // After the model finishes inking, leave real time to finish writing on paper.
  return Math.round(HOLD_AFTER_MS * Math.min(2.4, Math.max(0.65, factor)));
}

/**
 * Pause after one character finishes inking before the next starts —
 * mimics lifting the pen and moving to the next box on the page.
 * Slow pace gets a longer rest; fast stays brief but still deliberate.
 */
export function gapBetweenCharsMs(pace = 'normal') {
  const factor = PACE_FACTOR[pace] ?? 1;
  return Math.round(1100 * Math.min(2.2, Math.max(0.75, factor)));
}

export const CHAR_COUNT = 10;
export const WORD_COUNT = 5;
export const SENTENCE_COUNT = 3;

export const CHAR_GATE = 8;
export const WORD_GATE = 5;
export const SENTENCE_GATE = 3;

/** Weighted shuffle (Efraimidis–Spirakis). Higher weight → earlier. */
export function weightedShuffle(items, weightFn, rng = Math.random) {
  return items
    .map((x) => ({ x, key: -Math.log(rng() + 1e-9) / Math.max(1e-6, weightFn(x)) }))
    .sort((a, b) => a.key - b.key)
    .map((o) => o.x);
}

/**
 * Rough stroke estimate when hanzi-writer data isn't loaded yet.
 * Prefer `override` (live stroke count from the writer) when available.
 */
export function estimateStrokeCount(hanzi, override = null) {
  if (override != null && override > 0) return Math.round(override);
  const chars = [...String(hanzi || '')].filter((c) => CHAR_BY_GLYPH[c] || /[\u4e00-\u9fff]/.test(c));
  if (chars.length === 0) return 4;
  if (chars.length > 1) {
    return chars.reduce((sum, c) => sum + estimateStrokeCount(c), 0);
  }
  const char = chars[0];
  try {
    const comps = getComponentsForChar(char);
    if (comps?.length) return Math.max(2, Math.min(18, 3 + comps.length * 2));
  } catch { /* */ }
  const cp = char.codePointAt(0) || 0x4e00;
  return ((cp - 0x4e00) % 14) + 3; // 3..16
}

/**
 * Wall-clock display window for one item. Animation speed should finish ink
 * within this window; HOLD_AFTER_MS is applied by the runner after complete.
 */
export function displayDurationMs({ strokes, status = 'learning', level = 'char' } = {}) {
  const n = Math.max(1, strokes || 4);
  let ms = BASE_MS + n * MS_PER_STROKE;
  ms *= STATUS_TIME_FACTOR[status] || 1;
  if (level === 'word') ms *= 1.05;
  // Sentences already sum char strokes; slight compress so they don't drag.
  if (level === 'sentence') ms *= 0.88;
  return Math.round(Math.min(MAX_ITEM_MS, Math.max(MIN_ITEM_MS, ms)));
}

/** hanzi-writer strokeAnimationSpeed so animateCharacter ≈ durationMs. */
export function strokeAnimationSpeedFor(durationMs, strokeCount) {
  const n = Math.max(1, strokeCount || 4);
  // Library default ~1; higher = faster. Target: n strokes ≈ durationMs.
  // Empirically ~1 unit ≈ 600ms per stroke at speed 1 with delayBetweenStrokes.
  const targetPerStroke = durationMs / n;
  const speed = 600 / Math.max(180, targetPerStroke);
  // Floor low enough that Slow windows actually keep drawing the whole time.
  return Math.min(4, Math.max(0.18, speed));
}

export function eligibleGlyphs(statusMap) {
  const out = [];
  for (const [char, status] of statusMap) {
    if (!KNOWN_STATUSES.has(status)) continue;
    if (!CHAR_BY_GLYPH[char]) continue;
    out.push({ char, status });
  }
  return out;
}

/** Hanzi codepoints in text (ignores punctuation / latin). */
export function hanziCharsIn(text) {
  return [...String(text || '')].filter((c) => /[\u4e00-\u9fff]/.test(c));
}

/** True when every hanzi in `text` is in the known Characters set. */
export function allHanziKnown(text, knownSet) {
  const chars = hanziCharsIn(text);
  if (chars.length === 0) return false;
  return chars.every((c) => knownSet.has(c));
}

/**
 * Multi-char studied words whose *every* glyph is already on the Characters map.
 * “Seen in a tale” is not enough — the meaning must have been graded (`isStudied`).
 */
export function eligibleWords(srsMap, knownSet) {
  const out = [];
  for (const w of ALL_VOCAB) {
    if (!w?.hanzi || [...w.hanzi].length < 2) continue;
    if (!isStudied(srsMap?.[w.id])) continue;
    const chars = hanziCharsIn(w.hanzi);
    if (chars.length < 2) continue;
    const uniq = [...new Set(chars)];
    if (!uniq.every((c) => knownSet.has(c))) continue;
    out.push({ word: w, chars: uniq });
  }
  return out;
}

function metaForVocab(word) {
  if (!word) return { pinyin: '', english: '' };
  return { pinyin: word.pinyin || '', english: word.english || '' };
}

function metaForChar(char) {
  const ids = HANZI_TO_IDS[char] || [];
  const exact = ids.find((id) => VOCAB_BY_ID[id]?.hanzi === char);
  const id = exact || ids[0] || null;
  const w = id ? VOCAB_BY_ID[id] : null;
  return { wordId: id, ...metaForVocab(w) };
}

function worstStatus(chars, statusByChar) {
  const rank = { exposed: 0, learning: 1, learned: 2 };
  let worst = 'learned';
  for (const c of chars) {
    const st = statusByChar.get(c) || 'learning';
    if ((rank[st] ?? 1) < (rank[worst] ?? 1)) worst = st;
  }
  return worst;
}

/**
 * Build a full session queue: chars → words → sentences (skip empty levels).
 *
 * @param {object} srsMap
 * @param {object} [opts]
 * @param {Map} [opts.statusMap]
 * @param {() => number} [opts.rng]
 * @param {string[]} [opts.focusStatuses] — optional; defaults to Learning-only.
 *   Handwriting never pulls unknown/exposed (no discovery through this surface).
 * @returns {{ items: Array, empty: boolean, focusStatuses: string[]|null }}
 */
export function buildNotebookSession(srsMap = {}, opts = {}) {
  const rng = opts.rng || Math.random;
  const statusMap = opts.statusMap || buildStatusMap(srsMap);
  // Default Learning-only. Callers may pass a subset of HANDWRITING_STATUSES.
  const focusStatuses = Array.isArray(opts.focusStatuses) && opts.focusStatuses.length
    ? opts.focusStatuses.filter((s) => HANDWRITING_STATUSES.has(s))
    : ['learning'];
  const allow = new Set(focusStatuses.length ? focusStatuses : ['learning']);
  rerollSentenceVariety();

  const glyphs = eligibleGlyphs(statusMap).filter((g) => allow.has(g.status));
  const statusByChar = new Map(glyphs.map((g) => [g.char, g.status]));
  const knownSet = new Set(glyphs.map((g) => g.char));
  // Learning stock may be small — still run a short round.
  const charGate = glyphs.length >= CHAR_GATE ? CHAR_GATE : 1;
  const wordGate = glyphs.length >= WORD_GATE ? WORD_GATE : 1;
  const sentenceGate = glyphs.length >= SENTENCE_GATE ? SENTENCE_GATE : 1;

  const items = [];

  if (glyphs.length >= charGate) {
    const picked = weightedShuffle(
      glyphs,
      (g) => STATUS_POOL_WEIGHT[g.status] || 1,
      rng,
    ).slice(0, Math.min(CHAR_COUNT, glyphs.length));
    for (const g of picked) {
      const strokes = estimateStrokeCount(g.char);
      const meta = metaForChar(g.char);
      items.push({
        level: 'char',
        text: g.char,
        wordId: meta.wordId,
        pinyin: meta.pinyin,
        english: meta.english,
        status: g.status,
        strokes,
        durationMs: displayDurationMs({ strokes, status: g.status, level: 'char' }),
      });
    }
  }

  const words = eligibleWords(srsMap, knownSet);
  if (words.length >= wordGate) {
    const picked = weightedShuffle(words, () => 1, rng).slice(0, Math.min(WORD_COUNT, words.length));
    for (const { word, chars } of picked) {
      const status = worstStatus(chars, statusByChar);
      if (chars.some((c) => !knownSet.has(c))) continue;
      const strokes = estimateStrokeCount(word.hanzi);
      const meta = metaForVocab(word);
      items.push({
        level: 'word',
        text: word.hanzi,
        wordId: word.id,
        pinyin: meta.pinyin,
        english: meta.english,
        status,
        strokes,
        durationMs: displayDurationMs({ strokes, status, level: 'word' }),
      });
    }
  }

  // Sentence level: only examples where *every* hanzi is already Learning.
  if (words.length >= sentenceGate || glyphs.length >= charGate) {
    const candidates = weightedShuffle(
      ALL_VOCAB.filter((w) => isStudied(srsMap?.[w.id]) && (sentences[w.id] || sentences[w.hanzi])),
      () => 1,
      rng,
    );
    let added = 0;
    for (const w of candidates) {
      if (added >= SENTENCE_COUNT) break;
      const pool = (sentences[w.id] || sentences[w.hanzi]).filter(
        (e) => !isWordOnlyExample(e?.zh, w.hanzi),
      );
      if (!pool.length) continue;
      const sample = pickComprehensibleSentence(pool, {
        variety: 'notebook',
        preferContains: w.hanzi,
      });
      if (!sample?.zh) continue;
      if (!allHanziKnown(sample.zh, knownSet)) continue;
      const chars = hanziCharsIn(sample.zh);
      if (chars.length < 2 || chars.length > 14) continue;
      const status = worstStatus(chars, statusByChar);
      const strokes = Math.min(48, estimateStrokeCount(chars.join('')));
      items.push({
        level: 'sentence',
        text: sample.zh,
        wordId: w.id,
        pinyin: sample.py || '',
        english: sample.en || '',
        status,
        strokes,
        durationMs: displayDurationMs({ strokes, status, level: 'sentence' }),
      });
      added += 1;
    }
    // Gate: drop sentence level if we couldn't gather enough.
    const minSentences = glyphs.length >= SENTENCE_GATE ? SENTENCE_GATE : 1;
    const sentenceItems = items.filter((i) => i.level === 'sentence');
    if (sentenceItems.length < minSentences) {
      for (let i = items.length - 1; i >= 0; i--) {
        if (items[i].level === 'sentence') items.splice(i, 1);
      }
    }
  }

  return { items, empty: items.length === 0, focusStatuses: [...allow] };
}

export const LEVEL_LABEL = {
  char: 'Characters',
  word: 'Words',
  sentence: 'Sentences',
};

/**
 * Best vocab id to grade for a notebook history item.
 * Prefers explicit wordId; else a single-char bank entry; else any HANZI_TO_IDS hit.
 */
export function resolveNotebookVocabId(item) {
  if (!item) return null;
  if (item.wordId && VOCAB_BY_ID[item.wordId]) return item.wordId;
  const text = String(item.text || '').trim();
  if (!text) return null;
  const chars = hanziCharsIn(text);
  if (chars.length === 1) {
    const ids = HANZI_TO_IDS[chars[0]] || [];
    const exact = ids.find((id) => VOCAB_BY_ID[id]?.hanzi === chars[0]);
    return exact || ids[0] || null;
  }
  const ids = HANZI_TO_IDS[text] || [];
  return ids[0] || null;
}

/** Pinyin + gloss for review UI (item fields first, then vocab lookup). */
export function notebookItemMeta(item) {
  if (!item) return { pinyin: '', english: '' };
  if (item.pinyin || item.english) {
    return { pinyin: item.pinyin || '', english: item.english || '' };
  }
  const id = resolveNotebookVocabId(item);
  return metaForVocab(id ? VOCAB_BY_ID[id] : null);
}
