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
//   3. Gentle mode gate — the default mix only assigns recall / reading / listening;
//      no writing / production / phonetics / recall-produce promotions.
//
// ALL THREE apply ONLY to the default path: focus-skill, focus-drill, weak, refresh
// and single-word sessions bypass the gate entirely. At itemsStudied ≥ 15 the path
// is byte-identical to the legacy behaviour (verified against the 70/30 blend).
//
// pickPool uses Math.random directly (no seed), so distributional assertions run many
// trials. getItemsStudied() persists a high-water floor to localStorage, so each test
// clears it in beforeEach and derives the unlock/newcomer state purely from its srsMap.
import { beforeEach, describe, expect, it } from 'vitest';

import { pickPool } from './Study.jsx';
import { STARTER_WORD_IDS } from '../constants/starterWords.js';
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

const modesOf = (pool) => pool.map((c) => c.mode);
const freshCount = (pool, srsMap) => pool.filter((c) => !srsMap[c.word.id]).length;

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

    const servedIds = pool.map((c) => c.word.id);
    // The FIRST cards served are the easiest starters, in list order.
    const lead = expected.slice(0, servedIds.length);
    expect(servedIds.slice(0, lead.length)).toEqual(lead);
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
  it('only assigns recall / reading / listening even when heavier skills are due', () => {
    // 8 studied words, each carrying an OVERDUE writing AND phonetics track — legacy
    // Smart Mix would surface those; a newcomer's gate must not.
    const srsMap = {};
    for (const w of hsk1.slice(0, 8)) srsMap[w.id] = studiedCard({ recall: true, writing: true, phonetics: true });

    const allowed = new Set(['recall', 'reading', 'listening']);
    for (let t = 0; t < 60; t++) {
      const pool = pickPool([1], srsMap, 12);
      for (const mode of modesOf(pool)) {
        expect(allowed.has(mode)).toBe(true);
      }
    }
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
});
