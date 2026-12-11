// ============================================================
// MEET CHECKS — quick retrieval right after new words are taught.
// ------------------------------------------------------------
// A first session used to be six "New word" teach cards and a Bloom taster:
// lots of exposure, no retrieval. After every 2–3 new words in a session we now
// slot in a 3-option meaning check of one word just taught (mode 'meet-check',
// MeetCheckCard.jsx).
//
// Grading is real but SRS-gentle: a correct pick is a normal 'good' recall rep;
// a miss writes NO lapse (the word stays met-but-ungraded, so the next session
// serves it first — Study.jsx `introducedUngraded`). A miss seconds after the
// teach card is a learning moment, not evidence the word was forgotten.
//
// Pure helpers only: the runner decides which words are new and whether a word
// can host the check; this module decides WHERE checks go.
// ============================================================

import { fillMeaningDistractors } from './Study.jsx';
import { isStudied } from './data.js';

export const MEET_CHECK_MODE = 'meet-check';

// Modes that never count as "a new word was taught here".
const NOT_TEACH_MODES = new Set(['bloom-taste', 'char-discover', MEET_CHECK_MODE]);

/**
 * Does this grade write to the SRS? Every grade does, except a MISSED quick
 * check: the word was taught moments ago, so a slip there shouldn't lapse it
 * (SM-2 'again' would also cut its ease). It stays met-but-ungraded instead.
 */
export function gradeWritesSrs(mode, ratingKey) {
  // Quick checks right after teaching never write SRS: a miss mustn't tank a
  // just-taught word, and a hit seconds later isn't evidence it was learned
  // (it would count toward Learned and stop the word being served first next
  // session). The check is for retrieval practice, not scheduling.
  void ratingKey;
  return mode !== MEET_CHECK_MODE;
}

/**
 * Split `n` new words into chunks of 2–3, as even as possible.
 * 0–1 → [] (nothing to check), 2 → [2], 4 → [2,2], 5 → [3,2], 7 → [3,2,2].
 */
export function meetCheckChunks(n) {
  const total = Math.max(0, Math.floor(Number(n) || 0));
  if (total < 2) return [];
  const k = Math.ceil(total / 3);
  const base = Math.floor(total / k);
  const extra = total % k;
  return Array.from({ length: k }, (_, i) => base + (i < extra ? 1 : 0));
}

/**
 * Insert a meet-check card after each chunk of 2–3 newly taught words.
 * The checked word is the earliest in its chunk that `canCheck` accepts (the
 * word taught a moment ago is the easiest recall, so it goes last).
 *
 * @param {Array<{word, mode}>} cards  the session pool, in serve order
 * @param {{ isNewWord:(w)=>boolean, canCheck:(w)=>boolean }} fns
 * @returns {Array<{word, mode}>} a new array; input untouched
 */
export function insertMeetChecks(cards, { isNewWord, canCheck } = {}) {
  if (!Array.isArray(cards) || !cards.length || typeof isNewWord !== 'function') return cards || [];
  const seen = new Set();
  const teachAt = []; // indices of the first card for each new word
  cards.forEach((c, i) => {
    const w = c?.word;
    if (!w || NOT_TEACH_MODES.has(c.mode) || seen.has(w.id)) return;
    if (!isNewWord(w)) return;
    seen.add(w.id);
    teachAt.push(i);
  });
  const sizes = meetCheckChunks(teachAt.length);
  if (!sizes.length) return cards.slice();

  const after = new Map(); // card index → check card to insert after it
  let start = 0;
  for (const size of sizes) {
    const chunk = teachAt.slice(start, start + size);
    start += size;
    const ordered = [...chunk.slice(0, -1), chunk[chunk.length - 1]];
    const pick = ordered.find((i) => !canCheck || canCheck(cards[i].word));
    if (pick == null) continue;
    after.set(chunk[chunk.length - 1], { word: cards[pick].word, mode: MEET_CHECK_MODE });
  }
  const out = [];
  cards.forEach((c, i) => {
    out.push(c);
    if (after.has(i)) out.push(after.get(i));
  });
  return out;
}

/** Three options (answer + 2 foils), shuffled; null when the word can't host it. */
export function meetCheckOptions(word) {
  if (!word?.english) return null;
  const foils = fillMeaningDistractors(word, { count: 2, excludeComponents: true, sameHsk: true, withWords: true });
  if (foils.length < 2) return null;
  return [
    { text: word.english, correct: true },
    ...foils.map((f) => ({ text: f.text, correct: false, word: f.word })),
  ].sort(() => Math.random() - 0.5);
}

/**
 * Slot quick checks into a built session: after every 2–3 words that will be
 * TAUGHT this session (the runner's introducedAtStart test: not introduced, not
 * studied, not a synthetic grammar card), check one of them.
 */
export function withMeetChecks(cards, srsMap) {
  return insertMeetChecks(cards, {
    isNewWord: (w) => {
      if (w?._grammarSynthetic === true) return false;
      const e = srsMap?.[w.id];
      return !(e && (e.introduced === true || isStudied(e)));
    },
    canCheck: (w) => !!meetCheckOptions(w),
  });
}
