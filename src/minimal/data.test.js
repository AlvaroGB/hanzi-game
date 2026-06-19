import { describe, it, expect } from 'vitest';
import { computeSkillMastery, dueCount, weakIds, drillSkillPrefs } from './data.js';

// These drive Home/Progress/Library, so lock down the pure SRS-metric logic.
// Fixtures mirror the live save's per-skill SM-2 card shape.

// One SM-2 skill track.
const card = (repetitions = 0, easeFactor = 2.5, nextReview = 0, interval = 0) =>
  ({ interval, repetitions, easeFactor, nextReview, lastSeen: 0 });

// A full multi-skill entry (all six tracks present), with per-skill overrides.
const entry = (over = {}) => ({
  recall: card(), reading: card(), listening: card(),
  production: card(), phonetics: card(), writing: card(),
  ...over,
});

describe('computeSkillMastery', () => {
  it('counts a skill as studied at reps>0 and mastered at reps>=7 (MASTERY_TARGET)', () => {
    const srsMap = {
      a: entry({ recall: card(1) }),  // studied, not yet mastered
      b: entry({ recall: card(7) }),  // studied + mastered (boundary)
      c: entry({ recall: card(0) }),  // introduced but untouched
    };
    const m = computeSkillMastery(srsMap);
    expect(m.recall).toEqual({ studied: 2, mastered: 1 });
    // a skill nobody practiced stays at zero
    expect(m.reading).toEqual({ studied: 0, mastered: 0 });
  });

  it('is safe on empty and null maps', () => {
    expect(computeSkillMastery({}).recall).toEqual({ studied: 0, mastered: 0 });
    expect(computeSkillMastery(null).recall).toEqual({ studied: 0, mastered: 0 });
  });
});

describe('dueCount', () => {
  const now = 1_000_000;

  it('counts only reviewed skills whose nextReview has passed', () => {
    const srsMap = {
      duePast:  entry({ recall: card(1, 2.5, now - 1) }),     // reviewed + overdue → due
      future:   entry({ reading: card(2, 2.5, now + 1000) }), // reviewed but not yet due
      brandNew: entry({ recall: card(0, 2.5, now - 1) }),     // reps 0 → a new card isn't "due"
    };
    expect(dueCount(srsMap, now)).toBe(1);
  });

  it('counts each word at most once even when several skills are due', () => {
    const srsMap = {
      a: entry({ recall: card(1, 2.5, now - 1), reading: card(1, 2.5, now - 1) }),
    };
    expect(dueCount(srsMap, now)).toBe(1);
  });

  it('returns 0 for an empty or null map', () => {
    expect(dueCount({}, now)).toBe(0);
    expect(dueCount(null, now)).toBe(0);
  });
});

describe('weakIds', () => {
  it('flags words with a repeatedly-failed skill (easeFactor<1.5 && reps>2)', () => {
    const srsMap = {
      weak:    entry({ production: card(3, 1.3) }), // low ease, enough reps → struggling
      healthy: entry({ recall: card(5, 2.5) }),     // strong ease → fine
      newish:  entry({ recall: card(1, 1.3) }),     // low ease but reps<=2 → not yet weak
    };
    expect(weakIds(srsMap)).toEqual(['weak']);
  });

  it('returns [] for an empty or null map', () => {
    expect(weakIds({})).toEqual([]);
    expect(weakIds(null)).toEqual([]);
  });
});

describe('drillSkillPrefs', () => {
  const now = 1_000_000;

  it('drills a word on the skill that is actually due, not recall', () => {
    // Only listening is due — the session must surface listening so its review
    // debt clears, never default to recall.
    const e = entry({ listening: card(2, 2.5, now - 86_400_000) });
    expect(drillSkillPrefs(e, now)[0]).toBe('listening');
  });

  it('orders multiple due skills by most-overdue first', () => {
    const e = entry({
      recall:    card(2, 2.5, now - 1 * 86_400_000), // 1 day overdue
      listening: card(2, 2.5, now - 5 * 86_400_000), // 5 days overdue → first
      reading:   card(2, 2.5, now - 3 * 86_400_000), // 3 days overdue
    });
    expect(drillSkillPrefs(e, now).slice(0, 3)).toEqual(['listening', 'reading', 'recall']);
  });

  it('breaks an exact overdue tie by weakest ease, then by demand rank', () => {
    const e = entry({
      reading:    card(2, 2.5, now - 86_400_000),  // same overdue, healthiest ease
      listening:  card(2, 1.4, now - 86_400_000),  // weakest ease → first
      production: card(2, 2.5, now - 86_400_000),  // tie on ease w/ reading, more demanding → before reading
    });
    expect(drillSkillPrefs(e, now).slice(0, 3)).toEqual(['listening', 'production', 'reading']);
  });

  it('falls back to non-due studied skills (weakest first), then recall', () => {
    // Nothing is due; prefer the weakest studied skill (shortest interval),
    // with recall always present as the final option.
    const e = entry({
      reading:   card(3, 2.5, now + 86_400_000, 10), // studied, not due, long interval
      listening: card(3, 2.5, now + 86_400_000, 2),  // studied, not due, shortest interval → first
    });
    const prefs = drillSkillPrefs(e, now);
    expect(prefs[0]).toBe('listening');
    expect(prefs[1]).toBe('reading');
    expect(prefs).toContain('recall');
  });

  it('defaults a brand-new / empty entry to recall only', () => {
    expect(drillSkillPrefs(entry(), now)).toEqual(['recall']);
    expect(drillSkillPrefs(null, now)).toEqual(['recall']);
  });
});

import { isWordMastered, masteredByHsk, beatenHskLevels, HSK_TOTALS } from './data.js';
import { VOCAB_BY_ID } from '../constants/vocabData.js';

// A fully-mastered card: recall practised + every skill at the mature threshold.
const mastered = () => ({
  recall: card(7), reading: card(7), listening: card(7),
  production: card(7), phonetics: card(7), writing: card(7), lastSeen: 1,
});

describe('isWordMastered', () => {
  it('requires recall practice and high mean strength', () => {
    expect(isWordMastered(mastered())).toBe(true);
    expect(isWordMastered(entry({ reading: card(7) }))).toBe(false); // no recall reps
    expect(isWordMastered(entry({ recall: card(1) }))).toBe(false);  // too weak
    expect(isWordMastered(null)).toBe(false);
  });
});

describe('beatenHskLevels', () => {
  const idsForHsk = (lvl) => Object.keys(VOCAB_BY_ID).filter(id => VOCAB_BY_ID[id].hsk === lvl);

  it('reports a level beaten once ≥90% of its words are mastered, and not before', () => {
    const ids = idsForHsk(1);
    expect(ids.length).toBeGreaterThan(0);
    // Master exactly 80% → not beaten yet.
    const eighty = Math.floor(ids.length * 0.8);
    const map1 = {};
    ids.slice(0, eighty).forEach(id => { map1[id] = mastered(); });
    expect(beatenHskLevels(map1)).not.toContain(1);
    // Master everything → beaten.
    const mapAll = {};
    ids.forEach(id => { mapAll[id] = mastered(); });
    expect(beatenHskLevels(mapAll)).toContain(1);
    expect(masteredByHsk(mapAll)[1]).toBe(ids.length);
  });

  it('has non-zero HSK totals for levels 1–3', () => {
    expect(HSK_TOTALS[1]).toBeGreaterThan(0);
    expect(HSK_TOTALS[2]).toBeGreaterThan(0);
    expect(HSK_TOTALS[3]).toBeGreaterThan(0);
  });
});

import { creditChatProduction } from './data.js';
import { saveGame, loadGame } from '../utils/saveLoad.js';

describe('creditChatProduction', () => {
  beforeEach(() => {
    const store = new Map();
    globalThis.localStorage = {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
      clear: () => store.clear(),
    };
  });

  const anHsk1 = () => Object.keys(VOCAB_BY_ID).find(k => VOCAB_BY_ID[k].hsk === 1);

  it('credits a production rep for each known word the learner used', () => {
    const id = anHsk1();
    const hanzi = VOCAB_BY_ID[id].hanzi;
    saveGame({ [id]: entry() }, undefined, null); // word introduced, no reps yet
    const credited = creditChatProduction(`我想说 ${hanzi}`);
    expect(credited).toContain(id);
    expect(loadGame().srsMap[id].production.repetitions).toBeGreaterThan(0);
  });

  it('is a no-op for empty input or words not in the learner\'s map', () => {
    saveGame({}, undefined, null);
    expect(creditChatProduction('')).toEqual([]);
    expect(creditChatProduction('hello there')).toEqual([]);
  });
});

import { getItemsStudied } from './data.js';

// The drill-unlock ladder rides on getItemsStudied = DISTINCT studied words, so it
// MUST be monotonic: an SRS lapse (repetitions → 0) can drop a word out of the
// "studied" set, and if the count followed it down a drill would re-lock after
// already firing its unlock notification — the "notification for a still-locked
// drill" bug.
describe('getItemsStudied — distinct studied words, monotonic', () => {
  beforeEach(() => {
    const store = new Map();
    globalThis.localStorage = {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
      clear: () => store.clear(),
    };
  });

  // Real in-scope (HSK 1–3) vocab ids — getItemsStudied filters by inScope, so the
  // fixtures must use ids the dictionary actually knows, not synthetic placeholders.
  const inScopeIds = Object.keys(VOCAB_BY_ID).filter(id => {
    const w = VOCAB_BY_ID[id];
    return w && w.hsk >= 1 && w.hsk <= 3;
  });
  // A srsMap of `n` distinct studied words (one successful recall rep each).
  const mapWithWords = (n) => {
    const m = {};
    for (let i = 0; i < n; i++) m[inScopeIds[i]] = entry({ recall: card(1) });
    return m;
  };

  it('counts distinct studied words, not the reps within them', () => {
    const id = inScopeIds[0];
    // A merely-introduced word (no successful rep on any skill) doesn't count.
    expect(getItemsStudied({ [id]: entry() })).toBe(0);
    // One word, many reps on one skill → still ONE studied word (not 5).
    expect(getItemsStudied({ [id]: entry({ recall: card(5) }) })).toBe(1);
  });

  it('seeds from the live studied-word count when nothing is stored yet', () => {
    expect(getItemsStudied(mapWithWords(220))).toBe(220);
  });

  it('does not drop when a lapse pushes a word out of the studied set', () => {
    expect(getItemsStudied(mapWithWords(220))).toBe(220);  // crosses an unlock
    // 219 words remain studied (one lapsed away)…
    expect(getItemsStudied(mapWithWords(219))).toBe(220);  // …but the mark holds
  });

  it('keeps climbing as more distinct words become studied', () => {
    expect(getItemsStudied(mapWithWords(100))).toBe(100);
    expect(getItemsStudied(mapWithWords(150))).toBe(150);
  });
});
