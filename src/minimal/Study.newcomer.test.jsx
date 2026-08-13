/* @vitest-environment jsdom */
// Newcomer "slow lift-off" guards for pickPool()'s DEFAULT Smart Mix path.
//
// A brand-new / freshly-reset learner (itemsStudied < 15) gets a gentler default
// session than a seasoned one:
//   1. Curated fresh ordering — the first cards served are the STARTER_WORD_IDS in
//      list order (easiest first), not a random shuffle of the fresh bucket.
//   2. New-word ramp — brand-new words per session are capped (≤3 while
//      itemsStudied < 6, ≤5 while < 15), freed slots back-filling from reviews, but
//      never yielding a too-short first session (floor ~6 for a truly-zero account).
//   3. Gentle mode gate — the default mix assigns recall / reading / listening, plus a
//      LIGHT phonetics blend (Layer 2): ≤1 tone-pair card per session, and only once the
//      learner has a footing (itemsStudied ≥ 5) AND a tone-pairable studied word exists —
//      none below the footing or without a tone pair. Still never writing / production /
//      recall-produce / sentence or discrimination promotions.
//
// ALL THREE apply ONLY to the default path: focus-skill, focus-drill, weak, refresh
// and single-word sessions bypass the gate entirely. At itemsStudied ≥ 15 the path
// is byte-identical to the legacy behaviour (verified against the 70/30 blend).
//
// pickPool uses Math.random directly (no seed), so distributional assertions run many
// trials. getItemsStudied() persists a high-water floor to localStorage, so each test
// clears it in beforeEach and derives the unlock/newcomer state purely from its srsMap.
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { pickPool, pickZeroLevelSentence, readingSample } from './Study.jsx';
import { STARTER_WORD_IDS } from '../constants/starterWords.js';
import { makeMultiTonePair } from './pinyinTone.js';
import { preloadSentenceVocab } from '../utils/sentenceVocab.js';
import vocabAll from '../hsk-vocabulary.json';

const hsk1 = vocabAll.filter((v) => v.hsk === 1);
const hsk1Ids = new Set(hsk1.map((w) => w.id));

const DAY = 86400000;
const NOW = Date.now();

// A studied, overdue card. Any track passed becomes a graded (reps>0), overdue track,
// so the word counts toward itemsStudied and legacy Smart Mix could surface that skill.
function studiedCard({ recall = true, writing = false, phonetics = false } = {}) {
  const c = { introduced: true, everCorrect: true, lastSeen: NOW - 5 * DAY };
  const track = (nextReview) => ({ repetitions: 2, interval: 3, easeFactor: 2.5, nextReview, lastSeen: NOW - 5 * DAY });
  if (recall) c.recall = track(NOW - 3 * DAY);
  if (writing) c.writing = track(NOW - 3 * DAY);
  if (phonetics) c.phonetics = track(NOW - 3 * DAY);
  return c;
}

const isCameo = (c) => c.mode === 'bloom-taste';
const corePool = (pool) => pool.filter((c) => !isCameo(c));
const modesOf = (pool) => corePool(pool).map((c) => c.mode);
const freshCount = (pool, srsMap) => corePool(pool).filter((c) => !srsMap[c.word.id]).length;

beforeAll(async () => {
  await preloadSentenceVocab();
});

beforeEach(() => {
  try { localStorage.clear(); } catch { /* no storage */ }
});

describe('pickPool newcomer — curated fresh ordering (lever 1)', () => {
  it('leads a zero account with STARTER_WORD_IDS order and never serves an empty session', () => {
    // Empty srsMap → itemsStudied 0, every candidate is fresh.
    const pool = pickPool([1], {}, 12);

    expect(pool.length).toBeGreaterThan(0);
    // Only the starter words that are real HSK-1 entries can lead; all of them are.
    const expected = STARTER_WORD_IDS.filter((id) => hsk1Ids.has(id));
    expect(expected.length).toBeGreaterThan(0);

    const servedIds = corePool(pool).map((c) => c.word.id);
    // The FIRST cards served are the easiest starters, in list order.
    const lead = expected.slice(0, servedIds.length);
    expect(servedIds.slice(0, lead.length)).toEqual(lead);
    // A Sentence Bloom cameo may trail the sitting; it is not part of the ramp.
    const cameo = pool.filter(isCameo);
    expect(cameo.length).toBeLessThanOrEqual(1);
  });
});

describe('pickPool newcomer — new-word ramp (lever 2)', () => {
  it('caps brand-new words at 3 while itemsStudied < 6', () => {
    // 4 studied words → itemsStudied 4 (early ramp). Reviews back-fill the freed slots.
    const srsMap = {};
    for (const w of hsk1.slice(0, 4)) srsMap[w.id] = studiedCard();

    for (let t = 0; t < 40; t++) {
      const pool = pickPool([1], srsMap, 12);
      expect(pool.length).toBeGreaterThan(0);
      expect(freshCount(pool, srsMap)).toBeLessThanOrEqual(3);
    }
  });

  it('fills an explicit extra Smart Mix round to the requested length', () => {
    // The regular Today path is gentle; the post-completion "extra Smart Mix"
    // CTA is an explicit opt-in and should honor Settings' session length.
    const srsMap = {};
    for (const w of hsk1.slice(0, 4)) srsMap[w.id] = studiedCard();

    const regular = pickPool([1], srsMap, 12);
    expect(freshCount(regular, srsMap)).toBeLessThanOrEqual(3);

    const extra = pickPool([1], srsMap, 12, null, false, null, null, false, {
      fillNewcomerSession: true,
    });
    expect(extra).toHaveLength(12);
    expect(freshCount(extra, srsMap)).toBeGreaterThan(3);
  });

  it('post-path extra sitting introduces no brand-new words for a newcomer', () => {
    const srsMap = {};
    for (const w of hsk1.slice(0, 4)) srsMap[w.id] = studiedCard();
    const extra = pickPool([1], srsMap, 12, null, false, null, null, false, {
      postPathExtra: true,
    });
    expect(freshCount(extra, srsMap)).toBe(0);
    expect(extra.length).toBeGreaterThan(0);
  });

  it('caps brand-new words at 5 while 6 ≤ itemsStudied < 15', () => {
    // 10 studied words → itemsStudied 10 (mid ramp).
    const srsMap = {};
    for (const w of hsk1.slice(0, 10)) srsMap[w.id] = studiedCard();

    let sawFresh = false;
    for (let t = 0; t < 40; t++) {
      const pool = pickPool([1], srsMap, 12);
      const fresh = freshCount(pool, srsMap);
      expect(fresh).toBeLessThanOrEqual(5);
      if (fresh > 0) sawFresh = true;
    }
    // New words still trickle in — the cap is a ceiling, not a shut-off.
    expect(sawFresh).toBe(true);
  });
});

describe('pickPool newcomer — gentle mode gate (lever 3)', () => {
  const phoneticsCount = (pool) => pool.filter((c) => c.mode === 'phonetics').length;

  it('never assigns writing/production, and allows ≤1 phonetics once itemsStudied ≥ 5', () => {
    // 8 tone-pairable studied words, each carrying an OVERDUE recall AND phonetics track.
    // Legacy Smart Mix would surface writing/production too; the gate blocks those, while
    // the phonetics blend (now allowed) is held to a single card per session by the cap.
    const pairable = hsk1.filter((w) => makeMultiTonePair(w.pinyin)).slice(0, 8);
    const srsMap = {};
    for (const w of pairable) srsMap[w.id] = studiedCard({ recall: true, phonetics: true });

    const allowed = new Set(['recall', 'reading', 'listening', 'phonetics']);
    let sawPhonetics = false;
    for (let t = 0; t < 80; t++) {
      const pool = pickPool([1], srsMap, 12);
      for (const mode of modesOf(pool)) expect(allowed.has(mode)).toBe(true);
      const n = phoneticsCount(pool);
      expect(n).toBeLessThanOrEqual(1); // hard per-session cap
      if (n > 0) sawPhonetics = true;
    }
    // The blend is live, not merely absent — phonetics is actually exercised across trials.
    expect(sawPhonetics).toBe(true);
  });

  it('assigns 0 phonetics below the footing (itemsStudied < 5)', () => {
    // 4 tone-pairable studied words → itemsStudied 4. The blend is OFF entirely, so the
    // composition is the plain gentle mix (no phonetics, no writing/production).
    const pairable = hsk1.filter((w) => makeMultiTonePair(w.pinyin)).slice(0, 4);
    const srsMap = {};
    for (const w of pairable) srsMap[w.id] = studiedCard({ recall: true, phonetics: true });

    const gentle = new Set(['recall', 'reading', 'listening']);
    for (let t = 0; t < 80; t++) {
      const pool = pickPool([1], srsMap, 12);
      expect(phoneticsCount(pool)).toBe(0);
      for (const mode of modesOf(pool)) expect(gentle.has(mode)).toBe(true);
    }
  });

  it('assigns 0 phonetics when no studied word is tone-pairable (even at itemsStudied ≥ 5)', () => {
    // 8 studied words that CANNOT host a tone pair (neutral-tone particles). itemsStudied
    // clears the footing, but with no tone-pairable word both the natural pass-through and
    // the injection are gated off by makeMultiTonePair — an empty phonetics fallback that
    // leaves the gentle composition otherwise unchanged.
    const notPairable = hsk1.filter((w) => !makeMultiTonePair(w.pinyin)).slice(0, 8);
    expect(notPairable.length).toBeGreaterThanOrEqual(5);
    const srsMap = {};
    for (const w of notPairable) srsMap[w.id] = studiedCard({ recall: true });

    const gentle = new Set(['recall', 'reading', 'listening']);
    for (let t = 0; t < 60; t++) {
      const pool = pickPool([1], srsMap, 12);
      expect(phoneticsCount(pool)).toBe(0);
      for (const mode of modesOf(pool)) expect(gentle.has(mode)).toBe(true);
    }
  });

  it('never assigns Read in context unless every other token is a starter or studied', () => {
    const studied = hsk1.slice(0, 4);
    const srsMap = {};
    for (const w of studied) srsMap[w.id] = studiedCard({ recall: true });
    const studiedIds = new Set(studied.map((w) => w.id));

    for (let t = 0; t < 40; t++) {
      const pool = pickPool([1], srsMap, 12);
      for (const card of corePool(pool)) {
        if (card.mode !== 'reading') continue;
        expect(pickZeroLevelSentence(card.word, studiedIds)).toBeTruthy();
        expect(readingSample(card.word, studiedIds)).toBeTruthy();
      }
    }
  });

  it('a zero account does not get reading cards for opaque example sentences', () => {
    const empty = new Set();
    for (let t = 0; t < 20; t++) {
      const pool = pickPool([1], {}, 12);
      for (const card of corePool(pool)) {
        if (card.mode !== 'reading') continue;
        expect(pickZeroLevelSentence(card.word, empty)).toBeTruthy();
      }
    }
  });
});

describe('pickPool — phonetics blend per-session cap (Layer 2)', () => {
  // Maximum phonetics pressure — many studied words all carrying an overdue phonetics
  // track — must still yield at most ONE phonetics card per session (the cap), across
  // both the natural pass-through and the injection paths.
  it('never assigns more than 1 phonetics card in a newcomer session, across many trials', () => {
    const pairable = hsk1.filter((w) => makeMultiTonePair(w.pinyin)).slice(0, 12);
    const srsMap = {};
    for (const w of pairable) srsMap[w.id] = studiedCard({ recall: true, phonetics: true });

    let maxPhon = 0;
    for (let t = 0; t < 100; t++) {
      const pool = pickPool([1], srsMap, 12);
      const n = pool.filter((c) => c.mode === 'phonetics').length;
      maxPhon = Math.max(maxPhon, n);
      expect(n).toBeLessThanOrEqual(1);
    }
    // Sanity: phonetics is actually exercised (the cap is a ceiling, not a shut-off).
    expect(maxPhon).toBe(1);
  });
});

describe('pickPool — legacy behaviour preserved at itemsStudied ≥ 15', () => {
  it('keeps the 70/30 studied/fresh blend at 20 studied words', () => {
    // Mirrors Study.smart-mix-variety's guard: 20 studied (due, not recent) + fresh.
    const srsMap = {};
    for (const w of hsk1.slice(0, 20)) srsMap[w.id] = studiedCard();

    for (let t = 0; t < 20; t++) {
      const pool = pickPool([1], srsMap, 12);
      const studiedInPool = pool.filter((c) => srsMap[c.word.id]).length;
      const fresh = pool.filter((c) => !srsMap[c.word.id]).length;
      expect(studiedInPool).toBe(9); // ceil(12 * 0.7)
      expect(fresh).toBe(3);
    }
  });

  it('allows full mode variety (e.g. writing) once past the newcomer threshold', () => {
    // 20 distinct-hanzi studied words with an overdue writing track. The gate is OFF,
    // so writing must surface at least once across trials.
    const srsMap = {};
    const words = hsk1.filter((w) => w.hanzi && w.hanzi.length >= 1).slice(0, 20);
    for (const w of words) srsMap[w.id] = studiedCard({ recall: true, writing: true });

    let sawWriting = false;
    for (let t = 0; t < 60 && !sawWriting; t++) {
      const pool = pickPool([1], srsMap, 12);
      if (modesOf(pool).includes('writing')) sawWriting = true;
    }
    expect(sawWriting).toBe(true);
  });
});

describe('pickPool — newcomer gate is bypassed for focused sessions', () => {
  it('serves the focused writing mode at itemsStudied 5 (a skill-focused launch ignores the gate)', () => {
    // 5 studied words → itemsStudied 5 (< 15). A focus-skill session must still serve
    // its focused skill; isNewcomer is false whenever a focus is active.
    const srsMap = {};
    for (const w of hsk1.slice(0, 5)) srsMap[w.id] = studiedCard();

    let sawWriting = false;
    for (let t = 0; t < 40 && !sawWriting; t++) {
      const pool = pickPool([1], srsMap, 12, /* focusSkill */ 'writing');
      if (modesOf(pool).includes('writing')) sawWriting = true;
    }
    expect(sawWriting).toBe(true);
  });

  it('still caps brand-new words when a skill spoke is opened at zero', () => {
    const pool = pickPool([1], {}, 12, /* focusSkill */ 'recall');
    expect(pool.length).toBeLessThanOrEqual(3);
  });
});
