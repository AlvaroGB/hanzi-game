/* @vitest-environment jsdom */
// Smart Mix variety guards for pickPool() (the studied-due selection + writing pacing).
//
// These lock in the four approved improvements:
//   1. Rotate the studied selection — a widened window sampled with overdue bias,
//      not a deterministic soonest-due top-N (back-to-back sessions used to re-serve
//      the exact same words).
//   2. Soft ~6h recently-seen cooldown that DEMOTES (never excludes) fresh words,
//      overridden when a word is genuinely overdue beyond OVERDUE_MARGIN_MS (SRS debt
//      always wins over freshness).
//   3. Writing cap: at most 2 writing cards per session, deduplicated by HANZI so two
//      meaning-entries of the same character can't both surface a writing (trace) card.
//
// pickPool uses Math.random directly (no seed), so the selection assertions are
// trials-based / probabilistic — we run many sessions and assert on the distribution.
import { beforeEach, describe, expect, it } from 'vitest';

import { pickPool } from './Study.jsx';
import { forgottenIds } from './data.js';
import vocabAll from '../hsk-vocabulary.json';

const hsk1 = vocabAll.filter((v) => v.hsk === 1);
const VOCAB_BY_ID = new Map(vocabAll.map((v) => [v.id, v]));

const DAY = 86400000;
const HOUR = 3600000;
const NOW = Date.now();

// A studied multi-entry card. Any track with a nextReview timestamp becomes "due"
// at (or overdue past) that time; lastSeen drives the recently-seen cooldown.
function studiedCard({ recallNext = null, writingNext = null, lastSeen = 0 } = {}) {
  const c = { introduced: true, everCorrect: true, lastSeen };
  if (recallNext != null) c.recall = { repetitions: 3, interval: 5, easeFactor: 2.5, nextReview: recallNext, lastSeen };
  if (writingNext != null) c.writing = { repetitions: 2, interval: 3, easeFactor: 2.1, nextReview: writingNext, lastSeen };
  return c;
}

// A forgotten card (every track lapsed to reps 0) — matches isWordForgotten.
function forgottenCard() {
  return { introduced: true, everCorrect: true, recall: { repetitions: 0, interval: 0, easeFactor: 2.5, nextReview: 0 } };
}

const idsOf = (pool) => new Set(pool.map((c) => c.word.id));
const writingCards = (pool) => pool.filter((c) => c.mode === 'writing');

beforeEach(() => {
  // getItemsStudied() reads a persisted floor from localStorage; clear it so each
  // test's unlock state derives only from its own srsMap.
  try { localStorage.clear(); } catch { /* no storage */ }
});

describe('pickPool — overdue debt overrides the recently-seen cooldown (change 1 + 2)', () => {
  it('surfaces a genuinely-overdue word every session even though it was just seen', () => {
    const srsMap = {};
    // Target: recall due 2 days ago (debt well beyond the 12h margin) yet seen 1h ago.
    const target = hsk1[0];
    srsMap[target.id] = studiedCard({ recallNext: NOW - 2 * DAY, lastSeen: NOW - HOUR });
    // A wall of filler that is due-now AND recently seen — i.e. cooldown-demoted. If the
    // cooldown could starve real debt, these would crowd the target out.
    for (const w of hsk1.slice(1, 25)) {
      srsMap[w.id] = studiedCard({ recallNext: NOW - 1000, lastSeen: NOW - HOUR });
    }

    const TRIALS = 60;
    let appeared = 0;
    for (let t = 0; t < TRIALS; t++) {
      const pool = pickPool([1], srsMap, 12);
      if (idsOf(pool).has(target.id)) appeared++;
    }
    // Force-included as SRS debt: it must show virtually always. Allow no misses.
    expect(appeared).toBe(TRIALS);
  });
});

describe('pickPool — studied selection rotates (change 1)', () => {
  it('has measurably lower cross-session overlap than the old strict top-N (which was 1.0)', () => {
    const srsMap = {};
    // 30 studied words, all due (within the overdue margin so none are force-included)
    // and never recently seen — so all land in the weighted-sample "rest" pool.
    const studied = hsk1.slice(0, 30);
    for (const w of studied) srsMap[w.id] = studiedCard({ recallNext: NOW - 1000, lastSeen: 0 });
    const studiedIds = new Set(studied.map((w) => w.id));

    const TRIALS = 40;
    const studiedSubsets = [];
    for (let t = 0; t < TRIALS; t++) {
      const pool = pickPool([1], srsMap, 12);
      studiedSubsets.push([...idsOf(pool)].filter((id) => studiedIds.has(id)));
    }

    // Average pairwise Jaccard-style overlap (shared / studyTarget). The OLD code sliced
    // a deterministic soonest-due top-N, giving the identical set every session → 1.0.
    let sum = 0, pairs = 0;
    for (let i = 0; i < studiedSubsets.length; i++) {
      for (let j = i + 1; j < studiedSubsets.length; j++) {
        const a = new Set(studiedSubsets[i]);
        const shared = studiedSubsets[j].filter((id) => a.has(id)).length;
        sum += shared / Math.max(1, studiedSubsets[i].length);
        pairs++;
      }
    }
    const avgOverlap = sum / pairs;
    // Sampling 9 of a 16-word window predicts ~0.56 overlap; assert comfortably under 1.0.
    expect(avgOverlap).toBeLessThan(0.85);
  });
});

describe('pickPool — writing pacing (change 3)', () => {
  it('never assigns more than 2 writing cards in a session, across many trials', () => {
    const srsMap = {};
    // 30 distinct-hanzi studied words, each with an overdue writing track — maximum
    // writing pressure. Without the cap, Smart Mix would surface far more than 2.
    const words = hsk1.filter((w) => w.hanzi && w.hanzi.length >= 1).slice(0, 30);
    for (const w of words) {
      srsMap[w.id] = studiedCard({ recallNext: NOW - 1000, writingNext: NOW - 2 * DAY, lastSeen: 0 });
    }

    let maxWriting = 0;
    for (let t = 0; t < 80; t++) {
      const pool = pickPool([1], srsMap, 12);
      const n = writingCards(pool).length;
      maxWriting = Math.max(maxWriting, n);
      expect(n).toBeLessThanOrEqual(2);
    }
    // Sanity: writing should actually be exercised, not merely absent.
    expect(maxWriting).toBeGreaterThan(0);
  });

  it('never assigns writing twice for the same hanzi (two meaning-entries of one character)', () => {
    // Two HSK-1 meaning entries that share the hanzi 在. Both carry an overdue writing
    // track, so without the per-hanzi dedup both would trace the identical strokes.
    const zaiA = VOCAB_BY_ID.get('在_be_at');
    const zaiB = VOCAB_BY_ID.get('在_at');
    expect(zaiA && zaiB).toBeTruthy();
    expect(zaiA.hanzi).toBe('在');
    expect(zaiB.hanzi).toBe(zaiA.hanzi);

    const srsMap = {};
    srsMap[zaiA.id] = studiedCard({ writingNext: NOW - 2 * DAY, lastSeen: 0 });
    srsMap[zaiB.id] = studiedCard({ writingNext: NOW - 2 * DAY, lastSeen: 0 });

    for (let t = 0; t < 80; t++) {
      const pool = pickPool([1], srsMap, 12);
      const wCards = writingCards(pool);
      // No two writing cards in a session may share a hanzi.
      const hanzis = wCards.map((c) => c.word.hanzi);
      expect(new Set(hanzis).size).toBe(hanzis.length);
      // Specifically, the 在 pair (both always in the pool) never both trace.
      expect(hanzis.filter((h) => h === '在').length).toBeLessThanOrEqual(1);
    }
  });
});

describe('pickPool — preserved behaviour (change guardrails)', () => {
  it('keeps the 70/30 studied/fresh blend', () => {
    const srsMap = {};
    // 20 studied (due, not recent) + plenty of fresh vocab available.
    for (const w of hsk1.slice(0, 20)) srsMap[w.id] = studiedCard({ recallNext: NOW - 1000, lastSeen: 0 });

    for (let t = 0; t < 20; t++) {
      const pool = pickPool([1], srsMap, 12);
      const studiedInPool = pool.filter((c) => srsMap[c.word.id]).length;
      const freshInPool = pool.filter((c) => !srsMap[c.word.id]).length;
      // studyTarget = ceil(12 * 0.7) = 9, remainder fresh.
      expect(studiedInPool).toBe(9);
      expect(freshInPool).toBe(3);
    }
  });

  it('leaves refreshOnly untouched — a non-empty session drawn only from forgotten words', () => {
    const srsMap = {};
    const forgottenWords = hsk1.slice(0, 10);
    for (const w of forgottenWords) srsMap[w.id] = forgottenCard();
    const forgotten = new Set(forgottenIds(srsMap));
    expect(forgotten.size).toBe(10);

    const pool = pickPool([1], srsMap, 12, null, false, null, null, /* refreshOnly */ true);
    expect(pool.length).toBeGreaterThan(0);
    for (const c of pool) expect(forgotten.has(c.word.id)).toBe(true);
  });
});
