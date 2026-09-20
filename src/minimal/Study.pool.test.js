/* @vitest-environment jsdom */
// Regression guard for the "introduced-but-ungraded words are orphaned" bug.
//
// After a learner resets progress, every Smart-Mix session is brand-new teach cards.
// Advancing a teach card calls markSeen(), which writes an srsMap entry with
// lastSeen>0 and introduced:true but repetitions:0 on every skill track. The old
// pickPool built its studied/fresh blend from exactly two buckets:
//   • studiedWithDue — needs a skill track with reps>0 (via dueScore)
//   • fresh          — needs NO srsMap entry at all
// A just-taught word satisfies NEITHER (reps are 0, yet it HAS an entry), so it was
// never re-served and never earned a first graded rep. Nothing was ever graded →
// the daily ring, streak, "Studied", and "Due" counters stayed at 0 while the
// "discovered" (lastSeen>0) count kept climbing. Exactly the user report.
//
// The fix folds these "learning in progress" words into the studied portion of the
// blend, ahead of brand-new fresh discovery. These tests exercise pickPool() straight
// with a synthetic srsMap. The introduced-ungraded assertions FAIL against the pre-fix
// code (served in 0 of N sessions) and PASS after it.
import { describe, expect, it } from 'vitest';

import { pickPool } from './Study.jsx';
import vocabAll from '../hsk-vocabulary.json';
import { ensureHskLevels } from '../constants/vocabData.js';

const hsk1 = vocabAll.filter((v) => v.hsk === 1);

const now = Date.now();
const DAY = 86400000;

// An introduced word whose teach card was advanced but which has never been graded:
// lastSeen + introduced set, every skill track still at repetitions 0 (dueScore → null).
function introducedUngradedCard() {
  return {
    introduced: true,
    lastSeen: now - DAY,
    recall: { repetitions: 0, interval: 0, easeFactor: 2.5, nextReview: 0, lastSeen: now - DAY },
  };
}

// A studied, overdue word: one graded recall rep with nextReview in the past.
function gradedDueCard() {
  return {
    introduced: true,
    everCorrect: true,
    lastSeen: now - 5 * DAY,
    recall: { repetitions: 2, interval: 3, easeFactor: 2.5, nextReview: now - 3 * DAY, lastSeen: now - 5 * DAY },
  };
}

describe('pickPool — introduced-but-ungraded words are re-served (orphan-word bug)', () => {
  const RUNS = 50;

  it('serves an introduced-but-ungraded word across sessions (was 0 of N before the fix)', () => {
    const introId = hsk1[0].id;
    const srsMap = { [introId]: introducedUngradedCard() };

    let servedCount = 0;
    for (let i = 0; i < RUNS; i++) {
      const pool = pickPool([1], srsMap, 12);
      if (pool.some((c) => c.word.id === introId)) servedCount += 1;
    }
    // The whole point: it must come back. It has no schedule and is the only
    // learning-in-progress word, so it lands in the studied portion every session.
    expect(servedCount).toBeGreaterThan(0);
    expect(servedCount).toBe(RUNS);
  });

  it('still reviews a due HSK-1 word after the study focus moves to HSK 2', () => {
    const dueId = hsk1[0].id;
    const srsMap = { [dueId]: gradedDueCard() };
    const pool = pickPool([2], srsMap, 12);
    expect(pool.some((c) => c.word.id === dueId)).toBe(true);
    const fresh = pool.filter((c) => !srsMap[c.word.id]);
    expect(fresh.every((c) => c.word.hsk === 2 || c.mode === 'bloom-taste')).toBe(true);
  });

  it('serves an explicit Characters tap even when that meaning is outside the HSK focus', () => {
    const target = hsk1.find((v) => [...v.hanzi].length === 1);
    expect(target).toBeTruthy();
    const pool = pickPool([2], {}, 12, null, false, target.id, null, false, {
      wordHanzi: target.hanzi,
    });
    expect(pool.length).toBeGreaterThan(0);
    expect(pool.every((c) => c.word.id === target.id)).toBe(true);
    expect(pool.some((c) => c.mode === 'recall')).toBe(true);
  });

  it('opens a Study-next HSK 2 glyph while the learner is still on HSK 1', async () => {
    await ensureHskLevels([1, 2, 3]);
    const pool = pickPool([1], {}, 12, null, false, '心', null, false, { wordHanzi: '心' });
    expect(pool.length).toBeGreaterThan(0);
    expect(pool.every((c) => c.word.hanzi === '心' || c.word.hanzi.includes('心'))).toBe(true);
    expect(pool.some((c) => c.mode === 'recall')).toBe(true);
  });

  it('caps focus-drill starter top-up at the newcomer fresh cap', () => {
    const pool = pickPool([1], {}, 12, null, false, null, 'listening');
    expect(pool.length).toBeLessThanOrEqual(3);
    expect(pool.every((c) => c.mode === 'listening')).toBe(true);
  });

  it('caps a skill-spoke launch at the newcomer fresh cap too', () => {
    const pool = pickPool([1], {}, 12, 'recall');
    expect(pool.length).toBeLessThanOrEqual(3);
  });

  it('still serves a genuinely due/graded word, and still surfaces truly-fresh words', () => {
    const introId = hsk1[0].id;
    const dueId = hsk1[1].id;
    // hsk1[2..] have NO srsMap entry → truly fresh (teach cards).
    const srsMap = { [introId]: introducedUngradedCard(), [dueId]: gradedDueCard() };
    const knownIds = new Set([introId, dueId]);

    let dueServed = 0;
    let introServed = 0;
    let freshSeen = false;
    for (let i = 0; i < RUNS; i++) {
      const pool = pickPool([1], srsMap, 12);
      const ids = pool.map((c) => c.word.id);
      if (ids.includes(dueId)) dueServed += 1;
      if (ids.includes(introId)) introServed += 1;
      // Any served id without an srsMap entry is a brand-new (fresh) word.
      if (ids.some((id) => !knownIds.has(id))) freshSeen = true;
    }

    expect(dueServed).toBe(RUNS);       // due debt is never dropped
    expect(introServed).toBe(RUNS);     // learning-in-progress still re-served
    expect(freshSeen).toBe(true);       // new vocabulary keeps being introduced
  });

  it('does not double-count: an introduced-ungraded word appears at most once per session', () => {
    const introId = hsk1[0].id;
    const srsMap = { [introId]: introducedUngradedCard() };
    for (let i = 0; i < RUNS; i++) {
      const pool = pickPool([1], srsMap, 12);
      const occurrences = pool.filter((c) => c.word.id === introId).length;
      expect(occurrences).toBeLessThanOrEqual(1);
    }
  });
});
