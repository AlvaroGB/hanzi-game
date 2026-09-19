import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  computeSkillMastery, dueCount, dueBySkill, dueTomorrowCount, weakIds, forgottenIds, drillSkillPrefs,
  isStudied, everStudied, isWordForgotten, isWordSeen, isCharMapOnlyDiscovery, scrubCharMapOnlyDiscoveries,
} from './data.js';
import { VOCAB_BY_ID } from '../constants/vocabData.js';

// Real in-scope (HSK 1–3) vocab ids — dueCount/dueBySkill now filter by app scope
// (inScope), so due fixtures must use ids the dictionary actually knows. A stale
// or out-of-dictionary id must contribute nothing, which is the whole point of
// the scope guard (it's what let Due exceed Studied before the fix).
const IN_SCOPE_IDS = Object.keys(VOCAB_BY_ID).filter(
  (id) => VOCAB_BY_ID[id].hsk >= 1 && VOCAB_BY_ID[id].hsk <= 3,
);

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
  const [id0, id1, id2] = IN_SCOPE_IDS;

  it('counts only reviewed skills whose nextReview has passed', () => {
    const srsMap = {
      [id0]: entry({ recall: card(1, 2.5, now - 1) }),     // reviewed + overdue → due
      [id1]: entry({ reading: card(2, 2.5, now + 1000) }), // reviewed but not yet due
      [id2]: entry({ recall: card(0, 2.5, now - 1) }),     // reps 0 → a new card isn't "due"
    };
    expect(dueCount(srsMap, now)).toBe(1);
  });

  it('counts each word at most once even when several skills are due', () => {
    const srsMap = {
      [id0]: entry({ recall: card(1, 2.5, now - 1), reading: card(1, 2.5, now - 1) }),
    };
    expect(dueCount(srsMap, now)).toBe(1);
  });

  it('returns 0 for an empty or null map', () => {
    expect(dueCount({}, now)).toBe(0);
    expect(dueCount(null, now)).toBe(0);
  });

  // Regression: a due entry under a bogus / out-of-dictionary id (e.g. a retired
  // or pre-meaning-migration id) must NOT count — that stale-id leak is how Due
  // (168) exceeded Studied (139), which is impossible for in-scope words.
  it('ignores a due entry under an out-of-scope / unknown id', () => {
    const srsMap = {
      __not_a_real_word__: entry({ recall: card(1, 2.5, now - 1) }), // overdue but not in VOCAB
    };
    expect(dueCount(srsMap, now)).toBe(0);
    for (const v of Object.values(dueBySkill(srsMap, now))) expect(v).toBe(0);
  });

  it('a real overdue word still counts alongside a bogus one (only the bogus is dropped)', () => {
    const srsMap = {
      [id0]: entry({ recall: card(1, 2.5, now - 1) }),               // in-scope, overdue → counts
      __stale__: entry({ recall: card(1, 2.5, now - 1) }),           // out-of-scope → dropped
    };
    expect(dueCount(srsMap, now)).toBe(1);
    expect(dueBySkill(srsMap, now).recall).toBe(1);
  });

  // Invariant: for ANY srsMap, dueCount ≤ number of everCorrect in-scope entries.
  // due ⇒ reps>0 ⇒ everCorrect, and both are scoped, so due can never exceed the
  // studied-ever pool — the coherence guarantee this fix restores.
  it('invariant: dueCount ≤ count of everCorrect in-scope entries', () => {
    const withEverCorrect = (over) => { const e = entry(over); e.everCorrect = true; return e; };
    const srsMap = {
      [id0]: withEverCorrect({ recall: card(1, 2.5, now - 1) }),  // in-scope, due, everCorrect
      [id1]: withEverCorrect({ reading: card(2, 2.5, now - 1) }), // in-scope, due, everCorrect
      [id2]: entry({ recall: card(0, 2.5, now - 1) }),            // in-scope, not studied, not due
      __bogus__: withEverCorrect({ recall: card(1, 2.5, now - 1) }), // out-of-scope → excluded both sides
    };
    const everCorrectInScope = Object.entries(srsMap).filter(
      ([id, c]) => VOCAB_BY_ID[id] && everStudied(c),
    ).length;
    expect(dueCount(srsMap, now)).toBeLessThanOrEqual(everCorrectInScope);
    expect(dueCount(srsMap, now)).toBe(2);
    expect(everCorrectInScope).toBe(2);
  });
});

describe('dueTomorrowCount', () => {
  const now = 1_000_000;
  const [id0, id1, id2, id3] = IN_SCOPE_IDS;
  // Local-calendar day edges, computed the SAME way the selector does so the test
  // is timezone-independent (both derive midnight from the machine's local tz).
  const d = new Date(now);
  const startOfTomorrow = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
  const startOfDayAfter = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 2).getTime();
  const midTomorrow = startOfTomorrow + 12 * 3_600_000; // noon tomorrow, safely inside the window

  it('returns 0 for an empty or null map', () => {
    expect(dueTomorrowCount({}, now)).toBe(0);
    expect(dueTomorrowCount(null, now)).toBe(0);
  });

  it("counts a word whose skill falls due tomorrow, but not one due today or a reps-0 card", () => {
    const srsMap = {
      [id0]: entry({ recall: card(1, 2.5, midTomorrow) }),          // due tomorrow → counts
      [id1]: entry({ reading: card(2, 2.5, now - 1) }),             // already due (today's pile) → excluded
      [id2]: entry({ recall: card(0, 2.5, midTomorrow) }),          // reps 0 → not a real review → excluded
    };
    expect(dueTomorrowCount(srsMap, now)).toBe(1);
  });

  it("does NOT double-count today's pile: a word due now is skipped even if another skill is due tomorrow", () => {
    const srsMap = {
      [id0]: entry({ recall: card(1, 2.5, now - 1), reading: card(1, 2.5, midTomorrow) }),
    };
    // Already in today's Due count → must not also appear in tomorrow's forecast.
    expect(dueTomorrowCount(srsMap, now)).toBe(0);
  });

  it('excludes "later today" (before next local midnight) — that is not tomorrow', () => {
    const srsMap = {
      [id0]: entry({ recall: card(1, 2.5, startOfTomorrow - 1) }),  // last ms of today → excluded
    };
    expect(dueTomorrowCount(srsMap, now)).toBe(0);
  });

  it('boundary: start of tomorrow counts (inclusive); start of the day after does not (exclusive)', () => {
    const atStart = { [id0]: entry({ recall: card(1, 2.5, startOfTomorrow) }) };
    const lastMs  = { [id0]: entry({ recall: card(1, 2.5, startOfDayAfter - 1) }) };
    const dayAfter = { [id0]: entry({ recall: card(1, 2.5, startOfDayAfter) }) };
    expect(dueTomorrowCount(atStart, now)).toBe(1);   // [startOfTomorrow, …) inclusive
    expect(dueTomorrowCount(lastMs, now)).toBe(1);    // …startOfDayAfter) inclusive of last ms
    expect(dueTomorrowCount(dayAfter, now)).toBe(0);  // start of day after → out of window
  });

  it('counts each word at most once across the six skills', () => {
    const srsMap = {
      [id0]: entry({ recall: card(1, 2.5, midTomorrow), reading: card(1, 2.5, midTomorrow + 1) }),
    };
    expect(dueTomorrowCount(srsMap, now)).toBe(1);
  });

  it('mirrors dueCount scope: an out-of-scope / unknown id never forecasts', () => {
    const srsMap = {
      __not_a_real_word__: entry({ recall: card(1, 2.5, midTomorrow) }),
      [id3]: entry({ listening: card(1, 2.5, midTomorrow) }),        // in-scope on a non-recall skill → counts
    };
    expect(dueTomorrowCount(srsMap, now)).toBe(1);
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

describe('forgottenIds', () => {
  // Drives the "To refresh" review-session pool — it MUST match the predicate
  // behind Home's forgottenCount (isWordForgotten), not weakIds (struggling),
  // so the count Home shows and the session it opens agree.
  const lapsed = (over = {}) => {
    const c = entry(over);
    c.everCorrect = true; // learned in the past
    return c;
  };

  it('flags ever-learned words that have lapsed (all tracks reps 0, not mastered)', () => {
    const srsMap = {
      forgotten: lapsed(),                              // everCorrect, no live reps → forgotten
      live:      lapsed({ recall: card(3) }),           // still has live reps → studied, not forgotten
      mastered:  lapsed({ recall: card(8), reading: card(8), listening: card(8),
                          production: card(8), phonetics: card(8), writing: card(8) }),
      newish:    entry({ recall: card(0) }),            // never learned → not forgotten
    };
    expect(forgottenIds(srsMap)).toEqual(['forgotten']);
  });

  it('counts disuse-lapsed words that weakIds (struggling) misses — the count↔action bug', () => {
    // A word learned, then lapsed from plain disuse (every track reps 0, healthy
    // ease, never repeatedly failed): forgotten, but NOT struggling. The old
    // "To refresh" tap opened a weakIds pool and dropped the user on an empty
    // state; forgottenIds includes it so the pool matches the displayed count.
    const srsMap = { disused: lapsed() };
    expect(forgottenIds(srsMap)).toEqual(['disused']);
    expect(weakIds(srsMap)).toEqual([]); // struggling predicate doesn't see it
  });

  it('returns [] for an empty or null map', () => {
    expect(forgottenIds({})).toEqual([]);
    expect(forgottenIds(null)).toEqual([]);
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

// ── Look-alikes confusion tracking through rateWord (confusedWith) ───────────
// A WRONG Look-alikes pick must record the confused foil on the graded entry's
// confusedWith map, keyed by the foil's REAL vocab id (so getConfusablePairs,
// which looks the partner up via VOCAB_BY_ID, doesn't skip it). A CORRECT pick
// records nothing. This is the minimal-UI equivalent of classic's charDisc path.
import { rateWord } from './data.js';
import { getConfusablesForWord, charEnglish } from '../constants/confusables.js';
import { getLearnedPairs, _resetErrorPairsForTests } from '../systems/ErrorPatternEngine.js';

describe('confusable foil glosses (non-HSK look-alikes)', () => {
  it('resolves english for foils that are not single-char HSK vocab', () => {
    // 臼 is a classic look-alike of 白 / 日 and lives only in CHAR_PINYIN + gloss table.
    expect(charEnglish('臼')).toBeTruthy();
    expect(charEnglish('臼')).toMatch(/mortar/i);
  });

  it('every confusable foil of a single-char HSK word has english when it has pinyin', () => {
    let checked = 0;
    for (const w of Object.values(VOCAB_BY_ID)) {
      if ([...(w.hanzi || '')].length !== 1) continue;
      const info = getConfusablesForWord(w.hanzi, VOCAB_BY_ID);
      for (const e of info) {
        for (const c of e.confusables) {
          if (!c.pinyin) continue;
          checked += 1;
          expect(c.english, `missing gloss for foil ${c.char} of ${w.hanzi}`).toBeTruthy();
        }
      }
      if (checked > 80) break; // enough surface area; full map is covered by charEnglish sources
    }
    expect(checked).toBeGreaterThan(20);
  });
});

describe('rateWord — Look-alikes confusion (confusedWith)', () => {
  beforeEach(() => {
    const store = new Map();
    globalThis.localStorage = {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
      clear: () => store.clear(),
    };
    _resetErrorPairsForTests();
  });

  // Resolve a real (word, foil) pair the SAME way LookAlikesCard/confusableFoilFor
  // does, so the fixture tracks the live confusables data: the foil's vocab id is
  // whatever the enrichment loop attaches. Pick the first single-char word whose
  // foil resolves to a real vocab id.
  const findPair = () => {
    for (const w of Object.values(VOCAB_BY_ID)) {
      if (w.hsk < 1 || w.hsk > 3) continue;
      if ([...(w.hanzi || '')].length !== 1) continue;
      const info = getConfusablesForWord(w.hanzi, VOCAB_BY_ID);
      const e = info.find(x => x.char === w.hanzi && x.confusables.length);
      if (!e) continue;
      const withPy = e.confusables.filter(c => c.pinyin);
      const foil = (withPy.length ? withPy : e.confusables)[0];
      if (foil?.id && VOCAB_BY_ID[foil.id]) return { wordId: w.id, foilId: foil.id };
    }
    return null;
  };

  it('a wrong answer bumps confusedWith[foilVocabId] by 1, keyed by a real vocab id', () => {
    const pair = findPair();
    expect(pair).not.toBeNull();
    saveGame({ [pair.wordId]: entry() }, undefined, null);

    // LookAlikesCard threads { confusedWithId } only on an incorrect ('again') pick.
    rateWord(pair.wordId, 'reading', 'again', { confusedWithId: pair.foilId });
    const cw = loadGame().srsMap[pair.wordId].confusedWith;
    expect(cw[pair.foilId]).toBe(1);
    // The key MUST be a real vocab id or getConfusablePairs would drop it.
    expect(VOCAB_BY_ID[pair.foilId]).toBeTruthy();

    // A second wrong pick on the same pair increments the same counter.
    rateWord(pair.wordId, 'reading', 'again', { confusedWithId: pair.foilId });
    expect(loadGame().srsMap[pair.wordId].confusedWith[pair.foilId]).toBe(2);
    const learned = getLearnedPairs();
    expect(learned.some((p) => (
      (p.wordIdA === pair.wordId && p.wordIdB === pair.foilId)
      || (p.wordIdB === pair.wordId && p.wordIdA === pair.foilId)
    ) && p.count >= 2)).toBe(true);
  });

  it('a correct answer records no confusion (no options threaded)', () => {
    const pair = findPair();
    saveGame({ [pair.wordId]: entry() }, undefined, null);
    rateWord(pair.wordId, 'reading', 'good'); // correct → LookAlikesCard passes no options
    const cw = loadGame().srsMap[pair.wordId].confusedWith || {};
    expect(cw[pair.foilId]).toBeUndefined();
  });

  it('a wrong answer with no resolvable foil id records nothing (no crash)', () => {
    const pair = findPair();
    saveGame({ [pair.wordId]: entry() }, undefined, null);
    // foil with no vocab entry → LookAlikesCard threads undefined options.
    rateWord(pair.wordId, 'reading', 'again');
    expect(loadGame().srsMap[pair.wordId].confusedWith).toEqual({});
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

import { rateWord } from './data.js';
import { getStudyActivity, getDailyWordProgress } from '../utils/streak.js';

// ── rateWord counts each graded card ONCE in the heatmap (regression) ─────────
// incrementDailyWordCount already records study activity internally; rateWord must
// NOT also call recordStudyActivity, or every completed card would inflate the
// heatmap by 2 while the daily word goal advances by 1 (double-count bug).
describe('rateWord — one graded card counts once', () => {
  beforeEach(() => {
    const store = new Map();
    globalThis.localStorage = {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
      clear: () => store.clear(),
    };
  });

  const anInScopeId = () => Object.keys(VOCAB_BY_ID).find(
    (k) => VOCAB_BY_ID[k].hsk >= 1 && VOCAB_BY_ID[k].hsk <= 3,
  );
  const todayStr = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };

  it('increments study activity and daily word count by exactly one on a correct grade', () => {
    const id = anInScopeId();
    rateWord(id, 'recall', 'good'); // quality 4 → a successful grade

    expect(getStudyActivity()[todayStr()]).toBe(1); // heatmap: +1, not +2
    expect(getDailyWordProgress().count).toBe(1);    // daily goal: +1
  });

  it('counts failed grades as finished cards toward activity and goal', () => {
    const id = anInScopeId();
    rateWord(id, 'recall', 'again'); // quality 1 → a lapse

    expect(getStudyActivity()[todayStr()]).toBe(1);
    expect(getDailyWordProgress().count).toBe(1);
  });

  it('Hard is quality 3 (barely / tomorrow), not a full lapse — and counts toward the goal', () => {
    const id = anInScopeId();
    // Seed a mature recall card via Easy, then Hard: must keep reps > 0 and
    // drop interval to 1 day (sm2UpdateTuned quality === 3), not wipe to 0.
    rateWord(id, 'recall', 'easy');
    rateWord(id, 'recall', 'easy');
    const afterEasy = loadGame().srsMap[id].recall;
    expect(afterEasy.repetitions).toBeGreaterThan(0);

    rateWord(id, 'recall', 'hard');
    const afterHard = loadGame().srsMap[id].recall;
    expect(afterHard.repetitions).toBeGreaterThan(0); // NOT reset (that was the bug)
    expect(afterHard.interval).toBe(1);               // "Tomorrow" as the UI promises
    // Hard is a graded card → counts toward daily goal (+3 total)
    expect(getDailyWordProgress().count).toBe(3);
  });

  it('two correct grades add exactly two, never four', () => {
    const id = anInScopeId();
    rateWord(id, 'recall', 'good');
    rateWord(id, 'reading', 'easy');

    expect(getStudyActivity()[todayStr()]).toBe(2);
    expect(getDailyWordProgress().count).toBe(2);
  });
});

import { markTaleStorySeen, markSeen } from './data.js';
import * as saveLoad from '../utils/saveLoad.js';

// ── Tale-reading marks words SEEN (Part A) ───────────────────────────────────
// markTaleStorySeen credits, per the meaning-unit principle, exactly the ONE sense
// that appeared for every multi-meaning surface form, marks single-meaning words,
// skips punct/unknown, is idempotent, and does ONE save per call.
describe('markTaleStorySeen', () => {
  beforeEach(() => {
    const store = new Map();
    globalThis.localStorage = {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
      clear: () => store.clear(),
    };
    vi.restoreAllMocks();
  });

  // Fixtures verified against the live HANZI_TO_IDS / segmentSentence:
  //   他打。 → 他 (single id 他) + 打 (multi: 打_hit/打_play/打_make) + 。(punct)
  //   我说。 → 我 (single) + 说 (single) + 。(punct)
  // 龘 is a CJK char absent from the vocabulary → an 'unknown' token (no ids).

  it('marks the single resolved sense for a multi-meaning word, never the others', () => {
    saveLoad.saveGame({}, undefined, null);
    markTaleStorySeen({
      id: 't1',
      sentences: [{ zh: '他打。', sense: { '打': '打_play' } }],
    });
    const srs = saveLoad.loadGame().srsMap;
    // single-meaning 他 marked
    expect(srs['他'].recall.lastSeen).toBeGreaterThan(0);
    // ONLY the credited sense of 打
    expect(srs['打_play'].recall.lastSeen).toBeGreaterThan(0);
    expect(srs['打_hit']).toBeUndefined();
    expect(srs['打_make']).toBeUndefined();
  });

  it('marks words SEEN but NOT introduced (so they still get a teach card)', () => {
    saveLoad.saveGame({}, undefined, null);
    markTaleStorySeen({ id: 't2', sentences: [{ zh: '我说。' }] });
    const srs = saveLoad.loadGame().srsMap;
    expect(srs['我'].recall.lastSeen).toBeGreaterThan(0);
    expect(srs['我'].introduced).toBeUndefined(); // tale reading never teaches
    expect(srs['说'].recall.lastSeen).toBeGreaterThan(0);
  });

  it('skips punct and unknown (out-of-vocab) tokens', () => {
    saveLoad.saveGame({}, undefined, null);
    markTaleStorySeen({ id: 't3', sentences: [{ zh: '我龘。' }] }); // 龘 = out-of-vocab CJK
    const srs = saveLoad.loadGame().srsMap;
    expect(srs['我'].recall.lastSeen).toBeGreaterThan(0);
    expect(srs['龘']).toBeUndefined();
    expect(srs['。']).toBeUndefined();
  });

  it('skips (and warns on) a multi-meaning token with no/invalid sense — never guesses', () => {
    saveLoad.saveGame({}, undefined, null);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    // 打 is multi-meaning but no sense given → must be skipped, none of its senses marked
    markTaleStorySeen({ id: 't4', sentences: [{ zh: '他打。' }] });
    const srs = saveLoad.loadGame().srsMap;
    expect(srs['他'].recall.lastSeen).toBeGreaterThan(0); // the resolvable single still marked
    expect(srs['打_hit']).toBeUndefined();
    expect(srs['打_play']).toBeUndefined();
    expect(srs['打_make']).toBeUndefined();
    expect(warn).toHaveBeenCalled();
  });

  it('does exactly ONE saveGame per call (batched, not per-word)', () => {
    saveLoad.saveGame({}, undefined, null);
    const save = vi.spyOn(saveLoad, 'saveGame');
    markTaleStorySeen({
      id: 't5',
      sentences: [{ zh: '我说。' }, { zh: '他打。', sense: { '打': '打_hit' } }],
    });
    expect(save).toHaveBeenCalledTimes(1); // 3 words, ONE write
  });

  it('is idempotent — re-finishing a tale neither churns entries nor saves again', () => {
    saveLoad.saveGame({}, undefined, null);
    markTaleStorySeen({ id: 't6', sentences: [{ zh: '我说。' }] });
    const firstSeen = saveLoad.loadGame().srsMap['我'].recall.lastSeen;
    const save = vi.spyOn(saveLoad, 'saveGame');
    markTaleStorySeen({ id: 't6', sentences: [{ zh: '我说。' }] }); // re-finish
    expect(save).not.toHaveBeenCalled();                            // no needless write
    expect(saveLoad.loadGame().srsMap['我'].recall.lastSeen).toBe(firstSeen); // unchanged
  });

  it('is safe on a malformed story', () => {
    expect(() => markTaleStorySeen(null)).not.toThrow();
    expect(() => markTaleStorySeen({})).not.toThrow();
    expect(() => markTaleStorySeen({ sentences: [{}] })).not.toThrow();
  });
});

// ── Teach-card gate keys on `introduced`, not lastSeen (Part B) ───────────────
// A tale-seen word (lastSeen>0, introduced unset) must still be treated as NOT yet
// introduced; the study teach-card path (markSeen) then sets `introduced`. Legacy
// users are backfilled to introduced by the saveLoad v9→v10 migration.
describe('teach-card gate: introduced signal', () => {
  beforeEach(() => {
    const store = new Map();
    globalThis.localStorage = {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
      clear: () => store.clear(),
    };
  });

  // The gate Study.jsx applies: a word shows the teach card iff it isn't introduced.
  const isIntroduced = (e) => !!(e && e.introduced === true);

  it('a tale-seen word is NOT introduced → would show the teach card', () => {
    saveLoad.saveGame({}, undefined, null);
    markTaleStorySeen({ id: 'g1', sentences: [{ zh: '我说。' }] });
    const e = saveLoad.loadGame().srsMap['我'];
    expect(e.recall.lastSeen).toBeGreaterThan(0); // seen (in Library)
    expect(isIntroduced(e)).toBe(false);          // but the teach card still fires
  });

  it('after the study teach-card path runs, the word IS introduced', () => {
    saveLoad.saveGame({}, undefined, null);
    markTaleStorySeen({ id: 'g2', sentences: [{ zh: '我说。' }] });
    markSeen('我', 'recall'); // study teach-card path (mount / advanceIntro)
    expect(isIntroduced(saveLoad.loadGame().srsMap['我'])).toBe(true);
  });

  it('backfill: a legacy lastSeen>0 / reps>0 entry is treated as already introduced', () => {
    // Persist a pre-migration save (version 9) with a known but unflagged word.
    const legacy = {
      version: 9,
      srsMap: { '我': entry({ recall: card(3, 2.5, 0) , lastSeen: 12345 }) },
      stats: undefined,
    };
    saveLoad.writeLocalSaveData(legacy);
    const migrated = saveLoad.loadGame();
    expect(migrated.srsMap['我'].introduced).toBe(true); // not re-taught
    // Migrates all the way to the current save version (v9 → latest).
    expect(migrated.version).toBe(saveLoad.SAVE_VERSION);
    // v10→v11 also latches the monotonic everCorrect marker for a word with live reps.
    expect(migrated.srsMap['我'].everCorrect).toBe(true);
  });

  it('backfill: a v9 entry with NO progress is left un-introduced', () => {
    const legacy = {
      version: 9,
      srsMap: { '我': entry() }, // never seen, never repped
      stats: undefined,
    };
    saveLoad.writeLocalSaveData(legacy);
    expect(saveLoad.loadGame().srsMap['我'].introduced).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// Vocabulary-progress funnel (NESTED, monotonic) — discovered ⊇ studied ⊇ mastered,
// studied ⊇ forgotten. Mirrors the derivation done in loadSnapshot.
// ---------------------------------------------------------------------------

describe('vocabulary-progress funnel buckets', () => {
  // give a skill a lastSeen so the word is "discovered"
  const withSeen = (e) => {
    e.recall.lastSeen = Date.now();
    return e;
  };

  // 1) Never-correct discovered word: seen but no successful rep, not everCorrect.
  const discoveredOnly = withSeen(entry());
  // 2) Live-studied word: a successful rep on recall, everCorrect latched.
  const liveStudied = withSeen(entry({
    recall: card(3, 2.5, 0, 4),
  }));
  liveStudied.everCorrect = true;
  // 3) Mastered word: high reps across skills.
  const mastered = withSeen(entry({
    recall: card(8), reading: card(8), listening: card(8),
    production: card(8), phonetics: card(8), writing: card(8),
  }));
  mastered.everCorrect = true;
  // 4) Forgotten / "to refresh": was learned (everCorrect) but every track lapsed
  //    to reps 0, and not mastered.
  const forgotten = withSeen(entry());
  forgotten.everCorrect = true; // learned in the past

  it('classifies each bucket correctly', () => {
    // discoveredOnly: seen, not studied, not mastered, not forgotten
    expect(everStudied(discoveredOnly)).toBe(false);
    expect(isWordForgotten(discoveredOnly)).toBe(false);

    // liveStudied: everCorrect + still has live reps → studied but NOT forgotten
    expect(everStudied(liveStudied)).toBe(true);
    expect(isStudied(liveStudied)).toBe(true);
    expect(isWordForgotten(liveStudied)).toBe(false);

    // mastered: everCorrect + mastered → studied, mastered, NOT forgotten
    expect(everStudied(mastered)).toBe(true);
    expect(isWordMastered(mastered)).toBe(true);
    expect(isWordForgotten(mastered)).toBe(false);

    // forgotten: everCorrect, no live reps, not mastered → forgotten
    expect(everStudied(forgotten)).toBe(true);
    expect(isStudied(forgotten)).toBe(false);
    expect(isWordMastered(forgotten)).toBe(false);
    expect(isWordForgotten(forgotten)).toBe(true);
  });

  it('is NESTED & monotonic: discovered >= studied >= mastered, and studied counts forgotten', () => {
    const bucket = [discoveredOnly, liveStudied, mastered, forgotten];
    const discovered = bucket.filter(isWordSeen).length;
    const studied = bucket.filter(everStudied).length;     // everCorrect
    const masteredN = bucket.filter(isWordMastered).length;
    const forgottenN = bucket.filter(isWordForgotten).length;

    expect(discovered).toBe(4);
    expect(studied).toBe(3);   // liveStudied + mastered + forgotten (forgotten counted!)
    expect(masteredN).toBe(1);
    expect(forgottenN).toBe(1);

    // NESTED invariants
    expect(discovered).toBeGreaterThanOrEqual(studied);
    expect(studied).toBeGreaterThanOrEqual(masteredN);
    // forgotten is a subset of studied (NOT subtracted from it)
    expect(studied).toBeGreaterThanOrEqual(forgottenN);
  });
});

// Characters map taps stamp writing.lastSeen on 1-char vocab — that must NOT
// count as Meanings discovery. Writing reps (Study drills) still do.
describe('isWordSeen — Characters map does not discover meanings', () => {
  it('ignores writing.lastSeen alone', () => {
    const stub = entry();
    stub.writing.lastSeen = Date.now();
    expect(isWordSeen(stub)).toBe(false);
    expect(isCharMapOnlyDiscovery(stub)).toBe(true);
  });

  it('counts recall lastSeen and graded writing reps', () => {
    const fromStudy = entry();
    fromStudy.recall.lastSeen = Date.now();
    expect(isWordSeen(fromStudy)).toBe(true);

    const gradedWriting = entry();
    gradedWriting.writing.repetitions = 1;
    expect(isWordSeen(gradedWriting)).toBe(true);
    expect(isCharMapOnlyDiscovery(gradedWriting)).toBe(false);
  });

  it('scrubCharMapOnlyDiscoveries removes writing-only stubs', () => {
    const keep = entry();
    keep.recall.lastSeen = 1;
    const stub = entry();
    stub.writing.lastSeen = 1;
    const { map, removed } = scrubCharMapOnlyDiscoveries({ keep, stub });
    expect(removed).toBe(1);
    expect(map.keep).toBeTruthy();
    expect(map.stub).toBeFalsy();
  });
});

// ---------------------------------------------------------------------------
// everStudiedByHsk + monotonic Tea House gate. The gate must never re-lock when
// an already-learned HSK-1 word lapses (live reps reset to 0 by SM-2), because
// the count is keyed on the monotonic everCorrect flag, not live repetitions.
// ---------------------------------------------------------------------------
import { everStudiedByHsk, studiedByHsk, loadSnapshot } from './data.js';

describe('everStudiedByHsk — counts everCorrect words, monotonic across a lapse', () => {
  const hsk1Ids = Object.keys(VOCAB_BY_ID).filter((id) => VOCAB_BY_ID[id].hsk === 1);

  it('counts a word that was studied then lapsed (live reps 0) — unaffected by the lapse', () => {
    const id = hsk1Ids[0];
    // Word was learned in the past, but every track has since lapsed back to 0
    // live reps. everCorrect stays latched.
    const lapsed = entry();
    lapsed.everCorrect = true;
    const srsMap = { [id]: lapsed };

    // live-reps count does NOT see it...
    expect(studiedByHsk(srsMap)[1]).toBe(0);
    // ...but the monotonic count does.
    expect(everStudiedByHsk(srsMap)[1]).toBe(1);
    // shape is {1,2,3}; off-level buckets stay 0
    expect(everStudiedByHsk(srsMap)).toEqual({ 1: 1, 2: 0, 3: 0 });
  });

  it('ignores words not in VOCAB_BY_ID and never-correct words', () => {
    const neverCorrect = withSeenRecall(entry()); // discovered but everCorrect falsy
    const srsMap = {
      [hsk1Ids[0]]: neverCorrect,
      '__not_a_real_word__': (() => { const e = entry(); e.everCorrect = true; return e; })(),
    };
    expect(everStudiedByHsk(srsMap)[1]).toBe(0);
  });
});

describe('Tea House gate is monotonic — a lapse never re-locks it', () => {
  const hsk1Ids = Object.keys(VOCAB_BY_ID).filter((id) => VOCAB_BY_ID[id].hsk === 1);

  it('hsk1Complete stays true and hsk1Studied stays at the total after a lapse', () => {
    // Every HSK-1 word is everCorrect; ONE of them has since lapsed to 0 live reps.
    const srsMap = {};
    hsk1Ids.forEach((id, i) => {
      const e = i === 0
        ? entry()                                  // lapsed: everCorrect but reps 0
        : entry({ recall: card(3, 2.5, 0, 4) });   // still has live reps
      e.everCorrect = true;
      srsMap[id] = e;
    });

    // Write the save directly at the current version so loadSnapshot reads our
    // srsMap verbatim — saveGame()'s on-disk union (mergeSrsEntry) would both
    // merge against leftover test state and drop the top-level everCorrect flag.
    saveLoad.writeLocalSaveData({ version: saveLoad.SAVE_VERSION, srsMap, hskLevels: [1] });
    const snap = loadSnapshot();

    expect(snap.hsk1Complete).toBe(true);
    expect(snap.hsk1Studied).toBe(HSK_TOTALS[1]);
    // The full monotonic per-level map is exposed for the Stats HSK bars.
    expect(snap.studiedByHskLevel[1]).toBe(HSK_TOTALS[1]);
  });
});

// Small local helper used above to mark a recall track as seen-but-never-correct.
function withSeenRecall(e) {
  e.recall.lastSeen = Date.now();
  return e;
}
