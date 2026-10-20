import { describe, it, expect } from 'vitest';
import {
  ENDLESS_COOLDOWN,
  classifyEndlessWord,
  endlessDueAt,
  endlessPendingReturn,
  endlessReviewCooldown,
  selectEndlessWords,
} from './endlessPool.js';

const DAY = 86_400_000;
const NOW = 1_700_000_000_000;
const SESSION = NOW - 5 * 60_000;

function word(id) {
  return { id };
}

function words(ids) {
  return ids.map(word);
}

// Graded track. `nextReview` in the past → overdue; in the future → later.
function learned(nextReview, lastSeen = nextReview - DAY) {
  return {
    introduced: true,
    lastSeen,
    recall: { repetitions: 2, interval: 4, easeFactor: 2.5, nextReview, lastSeen },
  };
}

// SM-2 "again" this sitting: repetitions 0, interval 0, nextReview = lapse time.
function lapsed(nextReview) {
  return {
    introduced: true,
    lastSeen: nextReview,
    recall: { repetitions: 0, interval: 0, easeFactor: 2.3, nextReview, lastSeen: nextReview },
  };
}

// Teach card shown, never graded. nextReview 0 is the ungraded sentinel, not a lapse.
function met(lastSeen) {
  return {
    introduced: true,
    lastSeen,
    recall: { repetitions: 0, interval: 0, easeFactor: 2.5, nextReview: 0, lastSeen },
  };
}

// "Grade" a pick the way the long-run tests do: one successful rep, due tomorrow.
function grade(entry, now) {
  return {
    ...(entry || {}),
    introduced: true,
    lastSeen: now,
    recall: {
      repetitions: 1,
      interval: 1,
      easeFactor: 2.5,
      nextReview: now + DAY,
      lastSeen: now,
    },
  };
}

function idsOf(picked) {
  return picked.map((w) => w.id);
}

describe('endlessDueAt / classifyEndlessWord', () => {
  it('uses the soonest started track and ignores ungraded ones', () => {
    expect(endlessDueAt(null)).toBe(null);
    expect(endlessDueAt(undefined)).toBe(null);
    expect(endlessDueAt(met(NOW - DAY))).toBe(null);
    const entry = {
      introduced: true,
      lastSeen: NOW - DAY,
      recall: { repetitions: 2, interval: 3, easeFactor: 2.5, nextReview: NOW - 2 * DAY, lastSeen: NOW },
      listening: { repetitions: 0, interval: 0, easeFactor: 2.5, nextReview: 0, lastSeen: 0 },
      reading: { repetitions: 1, interval: 1, easeFactor: 2.5, nextReview: NOW - 5 * DAY, lastSeen: NOW },
    };
    expect(endlessDueAt(entry)).toBe(NOW - 5 * DAY);
  });

  it('classifies fresh, missed, overdue, met, later, and skip', () => {
    const ctx = { now: NOW, sessionStartMs: SESSION };
    expect(classifyEndlessWord(null, ctx)).toBe('fresh');
    expect(classifyEndlessWord(undefined, ctx)).toBe('fresh');
    expect(classifyEndlessWord(lapsed(SESSION + 1000), ctx)).toBe('missed');
    // A lapse from before this sitting is not "missed". With no graded track
    // left, an introduced word is met (available now), not overdue.
    expect(classifyEndlessWord(lapsed(SESSION - DAY), ctx)).toBe('met');
    expect(classifyEndlessWord(learned(NOW - DAY), ctx)).toBe('overdue');
    expect(classifyEndlessWord(learned(NOW), ctx)).toBe('overdue');
    expect(classifyEndlessWord(learned(NOW + DAY), ctx)).toBe('later');
    expect(classifyEndlessWord(met(NOW - 1000), ctx)).toBe('met');
    expect(classifyEndlessWord({}, ctx)).toBe(null);
    // Missed wins over an older overdue track on the same word. Both tracks'
    // lastSeen stay on the lapse: a later sighting would spend the return.
    expect(classifyEndlessWord({
      introduced: true,
      lastSeen: SESSION + 50,
      recall: { repetitions: 0, interval: 0, easeFactor: 2.3, nextReview: SESSION + 50, lastSeen: SESSION + 50 },
      reading: { repetitions: 3, interval: 6, easeFactor: 2.5, nextReview: NOW - 30 * DAY, lastSeen: SESSION + 50 },
    }, ctx)).toBe('missed');
  });
});

describe('one pending return per miss', () => {
  const ctx = { now: NOW, sessionStartMs: SESSION };

  it('treats a pending lapse as missed', () => {
    const entry = lapsed(SESSION + 1000);
    expect(endlessPendingReturn(entry, ctx)).toBe(true);
    expect(classifyEndlessWord(entry, ctx)).toBe('missed');
    const picked = selectEndlessWords({
      candidates: words(['m', 'due']),
      srsMap: { m: entry, due: learned(NOW - DAY) },
      ...ctx,
      history: [
        { id: 'm', isNew: false },
        ...Array.from({ length: ENDLESS_COOLDOWN }, (_, i) => ({ id: `p${i}`, isNew: false })),
      ],
      count: 1,
      allowNew: false,
    });
    expect(picked[0].id).toBe('m');
  });

  it('is not missed once another track was seen after the lapse', () => {
    const ctxRecall = { ...ctx, skills: ['recall'] };
    // Listening-only lapse does not count in a recall sitting.
    expect(endlessPendingReturn({
      introduced: true,
      lastSeen: SESSION + 500,
      recall: { repetitions: 2, interval: 4, easeFactor: 2.5, nextReview: NOW + DAY, lastSeen: SESSION + 500 },
      listening: { repetitions: 0, interval: 0, easeFactor: 2.3, nextReview: SESSION + 1000, lastSeen: SESSION + 1000 },
    }, ctxRecall)).toBe(false);

    const pending = {
      introduced: true,
      lastSeen: SESSION + 1000,
      recall: { repetitions: 0, interval: 0, easeFactor: 2.3, nextReview: SESSION + 1000, lastSeen: SESSION + 1000 },
      // phonetics is outside the recall scope and still spends the return.
      phonetics: { repetitions: 1, interval: 1, easeFactor: 2.5, nextReview: NOW + DAY, lastSeen: SESSION + 1000 },
    };
    expect(endlessPendingReturn(pending, ctxRecall)).toBe(true);
    expect(classifyEndlessWord(pending, ctxRecall)).toBe('missed');
    // The two Date.now() calls: lastSeen == lapse + 1000 is still pending.
    const withinSlack = {
      ...pending,
      phonetics: { ...pending.phonetics, lastSeen: SESSION + 1000 + 1000 },
    };
    expect(endlessPendingReturn(withinSlack, ctxRecall)).toBe(true);
    const spent = {
      ...pending,
      phonetics: { ...pending.phonetics, lastSeen: SESSION + 1000 + 1001 },
    };
    expect(endlessPendingReturn(spent, ctxRecall)).toBe(false);
    expect(classifyEndlessWord(spent, ctxRecall)).not.toBe('missed');

    // Spent lapse is overdue on reading, but the review window — not the 8-card
    // miss window — holds it. History is long enough to clear cooldown 8 and
    // shorter than the round-robin window, so a real miss would jump the queue.
    const ids = Array.from({ length: 20 }, (_, i) => `w${i}`);
    const srsMap = {
      spent: {
        introduced: true,
        lastSeen: SESSION + 3000,
        recall: { repetitions: 0, interval: 0, easeFactor: 2.3, nextReview: SESSION + 1000, lastSeen: SESSION + 1000 },
        reading: { repetitions: 2, interval: 4, easeFactor: 2.5, nextReview: NOW - 30 * DAY, lastSeen: SESSION + 3000 },
      },
    };
    ids.forEach((id, i) => {
      srsMap[id] = learned(NOW - (ids.length - i) * DAY);
    });
    const next = selectEndlessWords({
      candidates: words(['spent', ...ids]),
      srsMap,
      ...ctx,
      history: [
        { id: 'spent', isNew: false },
        ...ids.slice(0, ENDLESS_COOLDOWN).map((id) => ({ id, isNew: false })),
      ],
      count: 1,
      allowNew: false,
    });
    expect(next[0].id).toBe('w8');
  });

  it('is not missed when the lapsed word is absent from history', () => {
    // Fan-out can lapse a sibling that this sitting never queued.
    const picked = selectEndlessWords({
      candidates: words(['sibling', 'overdue']),
      srsMap: {
        sibling: lapsed(SESSION + 1000),
        overdue: learned(NOW - DAY),
      },
      ...ctx,
      history: [],
      count: 2,
      allowNew: false,
    });
    expect(idsOf(picked)).toEqual(['overdue', 'sibling']);
  });
});

describe('endlessReviewCooldown', () => {
  it('is at least the miss cooldown and at least one pass through the rest of the pool', () => {
    expect(endlessReviewCooldown(40)).toBe(39);
    expect(endlessReviewCooldown(3)).toBe(ENDLESS_COOLDOWN);
    expect(endlessReviewCooldown(1)).toBe(ENDLESS_COOLDOWN);
    expect(endlessReviewCooldown(40, 10)).toBe(39);
    expect(endlessReviewCooldown(100, 4)).toBe(99);
    expect(endlessReviewCooldown(5, 10)).toBe(10);
  });
});

describe('selectEndlessWords', () => {
  it('round-robins a large overdue pool instead of recycling after 8 cards', () => {
    // One card grades one track, so these stay overdue. The old 8-card window
    // brought w0 back at pick 9 while w9..w39 were still waiting.
    const ids = Array.from({ length: 40 }, (_, i) => `w${i}`);
    const srsMap = {};
    ids.forEach((id, i) => {
      srsMap[id] = learned(NOW - (ids.length - i) * DAY);
    });
    expect(endlessReviewCooldown(ids.length)).toBe(ids.length - 1);
    const picked = selectEndlessWords({
      candidates: words(ids),
      srsMap,
      now: NOW,
      sessionStartMs: SESSION,
      count: 36,
      allowNew: false,
    });
    expect(idsOf(picked)).toEqual(ids.slice(0, 36));

    const history = ids.slice(0, 9).map((id) => ({ id, isNew: false }));
    const next = selectEndlessWords({
      candidates: words(ids),
      srsMap,
      now: NOW,
      sessionStartMs: SESSION,
      history,
      count: 1,
      allowNew: false,
    });
    expect(next[0].id).toBe('w9');
  });

  it('still returns a cooled-down miss ahead of the round-robin in a large pool', () => {
    const ids = Array.from({ length: 20 }, (_, i) => `w${i}`);
    const srsMap = { missed: lapsed(SESSION + 1000) };
    ids.forEach((id, i) => {
      srsMap[id] = learned(NOW - (ids.length - i) * DAY);
    });
    const cooled = selectEndlessWords({
      candidates: words(['missed', ...ids]),
      srsMap,
      now: NOW,
      sessionStartMs: SESSION,
      history: [
        { id: 'missed', isNew: false },
        ...ids.slice(0, 8).map((id) => ({ id, isNew: false })),
      ],
      count: 1,
      allowNew: false,
    });
    expect(cooled[0].id).toBe('missed');

    const held = selectEndlessWords({
      candidates: words(['missed', ...ids]),
      srsMap,
      now: NOW,
      sessionStartMs: SESSION,
      history: [
        { id: 'missed', isNew: false },
        ...ids.slice(0, 7).map((id) => ({ id, isNew: false })),
      ],
      count: 1,
      allowNew: false,
    });
    expect(held[0].id).toBe('w7');
  });

  it('orders a run most-overdue first', () => {
    const ids = Array.from({ length: 12 }, (_, i) => `d${i}`);
    const srsMap = {};
    ids.forEach((id, i) => {
      srsMap[id] = learned(NOW - (ids.length - i) * DAY);
    });
    const candidates = words(ids);
    const history = [];
    const first = [];
    let now = NOW;
    for (let n = 0; n < ids.length; n++) {
      const batch = selectEndlessWords({
        candidates, srsMap, now, sessionStartMs: SESSION, history, count: 1, allowNew: false,
      });
      expect(batch).toHaveLength(1);
      first.push(batch[0].id);
      history.push({ id: batch[0].id, isNew: false });
      srsMap[batch[0].id] = grade(srsMap[batch[0].id], now);
      now += 10_000;
    }
    expect(first).toEqual(ids);
  });

  it('serves this-session misses before older overdue debt, but only after cooldown', () => {
    const fillers = Array.from({ length: 10 }, (_, i) => `f${i}`);
    const srsMap = {
      // Recall-only lapse. Latest (only) lapse is +5000.
      missed: lapsed(SESSION + 5000),
      // Two in-scope lapses. The sort key is the latest (+9000 on recall), not
      // the older reading lapse (+1000). No track was seen after that latest.
      missedLater: {
        introduced: true,
        lastSeen: SESSION + 9000,
        recall: { repetitions: 0, interval: 0, easeFactor: 2.3, nextReview: SESSION + 9000, lastSeen: SESSION + 9000 },
        reading: { repetitions: 0, interval: 0, easeFactor: 2.3, nextReview: SESSION + 1000, lastSeen: SESSION + 1000 },
      },
      old: learned(NOW - 30 * DAY),
    };
    for (const id of fillers) srsMap[id] = learned(NOW + 10 * DAY);
    const candidates = words(['missed', 'missedLater', 'old', ...fillers]);

    const heldBack = selectEndlessWords({
      candidates,
      srsMap,
      now: NOW,
      sessionStartMs: SESSION,
      // Last 8 include missedLater, so its return waits. `missed` was queued
      // earlier this sitting and sits outside the window.
      history: [
        { id: 'missed', isNew: false },
        ...fillers.slice(0, 7).map((id) => ({ id, isNew: false })),
        { id: 'missedLater', isNew: false },
      ],
      count: 1,
    });
    expect(idsOf(heldBack)).toEqual(['missed']);

    const cooled = selectEndlessWords({
      candidates,
      srsMap,
      now: NOW,
      sessionStartMs: SESSION,
      history: [
        { id: 'missedLater', isNew: false },
        { id: 'missed', isNew: false },
        ...fillers.slice(0, 8).map((id) => ({ id, isNew: false })),
      ],
      count: 3,
    });
    // Oldest latest-lapse first (+5000, then +9000), then the long-overdue word.
    expect(idsOf(cooled)).toEqual(['missed', 'missedLater', 'old']);
  });

  it('reviews in missed → overdue → met → later order', () => {
    const srsMap = {
      later: learned(NOW + 2 * DAY),
      met: met(NOW - DAY),
      overdue: learned(NOW - DAY),
      missed: lapsed(SESSION + 2000),
    };
    const picked = selectEndlessWords({
      candidates: words(['later', 'met', 'overdue', 'missed']),
      srsMap,
      now: NOW,
      sessionStartMs: SESSION,
      // Queued this sitting, but outside the miss window so the return is due.
      history: [
        { id: 'missed', isNew: false },
        ...Array.from({ length: ENDLESS_COOLDOWN }, (_, i) => ({ id: `pad${i}`, isNew: false })),
      ],
      count: 4,
      allowNew: false,
    });
    expect(idsOf(picked)).toEqual(['missed', 'overdue', 'met', 'later']);
  });

  it('orders met words by lastSeen and fresh words by freshRank, else input order', () => {
    const srsMap = {
      mLate: met(NOW - DAY),
      mEarly: met(NOW - 3 * DAY),
      mMid: met(NOW - 2 * DAY),
    };
    expect(idsOf(selectEndlessWords({
      candidates: words(['mLate', 'mEarly', 'mMid']),
      srsMap,
      now: NOW,
      sessionStartMs: SESSION,
      count: 3,
      allowNew: false,
    }))).toEqual(['mEarly', 'mMid', 'mLate']);

    const ranked = selectEndlessWords({
      candidates: words(['a', 'b', 'c', 'd']),
      srsMap: {},
      now: NOW,
      sessionStartMs: SESSION,
      count: 4,
      freshRank: (w) => (w.id === 'b' ? 0 : w.id === 'c' ? 1 : w.id === 'a' ? 2 : null),
    });
    // b (0), c (1), a (2), then unranked d keeps its place after the ranked ones.
    expect(idsOf(ranked)).toEqual(['b', 'c', 'a', 'd']);
  });

  it('keeps a 1-new-per-4-reviews ratio while due and fresh are both stocked', () => {
    const learnedIds = Array.from({ length: 12 }, (_, i) => `l${i}`);
    const freshIds = Array.from({ length: 4 }, (_, i) => `n${i}`);
    const srsMap = {};
    for (const id of learnedIds) srsMap[id] = learned(NOW - DAY);
    const picked = selectEndlessWords({
      candidates: words([...learnedIds, ...freshIds]),
      srsMap,
      now: NOW,
      sessionStartMs: SESSION,
      count: 10,
    });
    expect(idsOf(picked)).toEqual([
      'l0', 'l1', 'l2', 'l3', 'n0',
      'l4', 'l5', 'l6', 'l7', 'n1',
    ]);
  });

  it('respects an 8-card cooldown across 200 graded turns and introduces ~1/5 new', () => {
    const learnedIds = Array.from({ length: 30 }, (_, i) => `l${i}`);
    const freshIds = Array.from({ length: 30 }, (_, i) => `n${i}`);
    const srsMap = {};
    for (const id of learnedIds) srsMap[id] = learned(NOW - (30 - learnedIds.indexOf(id)) * DAY);
    const candidates = words([...learnedIds, ...freshIds]);
    const history = [];
    const picks = [];
    let now = NOW;
    for (let turn = 0; turn < 200; turn++) {
      const batch = selectEndlessWords({
        candidates, srsMap, now, sessionStartMs: SESSION, history, count: 1,
      });
      expect(batch).toHaveLength(1);
      const id = batch[0].id;
      const isNew = srsMap[id] == null;
      history.push({ id, isNew });
      picks.push({ id, isNew });
      srsMap[id] = grade(srsMap[id], now);
      now += 10_000;
    }

    expect(ENDLESS_COOLDOWN).toBe(8);
    for (let i = 0; i + 8 <= picks.length; i++) {
      const windowIds = picks.slice(i, i + 8).map((p) => p.id);
      expect(new Set(windowIds).size).toBe(8);
    }

    // 30 fresh words cannot fill 200 turns (30/200 = 0.15). While unseen words
    // remain — through the last introduction — the mix stays ~1 new per 4 reviews.
    let lastNew = -1;
    for (let i = 0; i < picks.length; i++) if (picks[i].isNew) lastNew = i;
    expect(lastNew).toBeGreaterThan(0);
    const prefix = picks.slice(0, lastNew + 1);
    const rate = prefix.filter((p) => p.isNew).length / prefix.length;
    expect(rate).toBeGreaterThanOrEqual(0.17);
    expect(rate).toBeLessThanOrEqual(0.23);
    expect(picks.filter((p) => p.isNew).length).toBe(freshIds.length);
  });

  it('cycles a pool smaller than the cooldown without stalling or back-to-back repeats', () => {
    const ids = ['a', 'b', 'c'];
    const srsMap = {
      a: learned(NOW - 3 * DAY),
      b: learned(NOW - 2 * DAY),
      c: learned(NOW - DAY),
    };
    const candidates = words(ids);
    const history = [];
    const picks = [];
    let now = NOW;
    for (let turn = 0; turn < 30; turn++) {
      const batch = selectEndlessWords({
        candidates, srsMap, now, sessionStartMs: SESSION, history, count: 1,
      });
      expect(batch).toHaveLength(1);
      picks.push(batch[0].id);
      history.push({ id: batch[0].id, isNew: false });
      srsMap[batch[0].id] = grade(srsMap[batch[0].id], now);
      now += 10_000;
    }
    expect(new Set(picks)).toEqual(new Set(ids));
    for (let i = 1; i < picks.length; i++) expect(picks[i]).not.toBe(picks[i - 1]);
    expect(picks.slice(0, 6)).toEqual(['a', 'b', 'c', 'a', 'b', 'c']);
  });

  it('with nothing due, still reviews soonest-first and still trickles new cards', () => {
    const laterIds = Array.from({ length: 10 }, (_, i) => `l${i}`);
    const freshIds = Array.from({ length: 6 }, (_, i) => `n${i}`);
    const srsMap = {};
    laterIds.forEach((id, i) => {
      srsMap[id] = learned(NOW + (i + 1) * DAY);
    });
    const picked = selectEndlessWords({
      candidates: words([...laterIds, ...freshIds]),
      srsMap,
      now: NOW,
      sessionStartMs: SESSION,
      count: 10,
    });
    expect(idsOf(picked)).toEqual([
      'l0', 'l1', 'l2', 'l3', 'n0',
      'l4', 'l5', 'l6', 'l7', 'n1',
    ]);

    const onlyLater = selectEndlessWords({
      candidates: words(laterIds),
      srsMap,
      now: NOW,
      sessionStartMs: SESSION,
      count: 3,
      allowNew: false,
    });
    expect(idsOf(onlyLater)).toEqual(['l0', 'l1', 'l2']);
  });

  it('changes the first pick when live progress changes, and treats a mid-session introduce as review', () => {
    const candidates = words(['w1', 'w2', 'w3']);
    const history = [];
    const fromA = selectEndlessWords({
      candidates,
      srsMap: {
        w1: learned(NOW - 10 * DAY),
        w2: learned(NOW - DAY),
        w3: learned(NOW + 2 * DAY),
      },
      now: NOW,
      sessionStartMs: SESSION,
      history,
      count: 1,
    });
    const fromB = selectEndlessWords({
      candidates,
      // Same history, but w1 was just graded and is not due until tomorrow.
      srsMap: {
        w1: learned(NOW + DAY),
        w2: learned(NOW - DAY),
        w3: learned(NOW + 2 * DAY),
      },
      now: NOW,
      sessionStartMs: SESSION,
      history,
      count: 1,
    });
    expect(fromA[0].id).toBe('w1');
    expect(fromB[0].id).toBe('w2');
    expect(fromA[0].id).not.toBe(fromB[0].id);

    // w1 was fresh earlier in the sitting and now has an entry. Four reviews
    // have followed, so the next card should be a new word — w3, not w1 again.
    const introduced = met(NOW - 500);
    expect(classifyEndlessWord(undefined, { now: NOW, sessionStartMs: SESSION })).toBe('fresh');
    expect(classifyEndlessWord(introduced, { now: NOW, sessionStartMs: SESSION })).toBe('met');
    const mid = selectEndlessWords({
      candidates: words(['w1', 'w3']),
      srsMap: { w1: introduced },
      now: NOW,
      sessionStartMs: SESSION,
      history: [
        { id: 'w1', isNew: true },
        { id: 'r1', isNew: false },
        { id: 'r2', isNew: false },
        { id: 'r3', isNew: false },
        { id: 'r4', isNew: false },
      ],
      count: 1,
    });
    expect(mid[0].id).toBe('w3');
  });

  it('never returns a fresh word when allowNew is false', () => {
    const srsMap = { w1: learned(NOW - DAY) };
    const picked = selectEndlessWords({
      candidates: words(['n1', 'w1', 'n2']),
      srsMap,
      now: NOW,
      sessionStartMs: SESSION,
      count: 4,
      allowNew: false,
    });
    expect(picked.length).toBeGreaterThan(0);
    expect(picked.every((w) => w.id === 'w1')).toBe(true);
    expect(selectEndlessWords({
      candidates: words(['n1', 'n2']),
      srsMap: {},
      now: NOW,
      sessionStartMs: SESSION,
      count: 5,
      allowNew: false,
    })).toEqual([]);
  });

  it('repeats a single candidate instead of stalling, and returns [] for none', () => {
    const solo = word('solo');
    const picked = selectEndlessWords({
      candidates: [solo],
      srsMap: { solo: learned(NOW - DAY) },
      now: NOW,
      sessionStartMs: SESSION,
      count: 5,
    });
    expect(picked).toHaveLength(5);
    expect(picked.every((w) => w === solo)).toBe(true);
    expect(selectEndlessWords({
      candidates: [],
      srsMap: {},
      now: NOW,
      sessionStartMs: SESSION,
      count: 3,
    })).toEqual([]);
    expect(selectEndlessWords({
      candidates: [word('skip')],
      srsMap: { skip: {} },
      now: NOW,
      sessionStartMs: SESSION,
      count: 3,
    })).toEqual([]);
  });

  it('shrinks cooldown instead of stalling when the only servable word was just shown', () => {
    const candidates = [word('due'), ...words(Array.from({ length: 9 }, (_, i) => `skip${i}`))];
    const srsMap = { due: learned(NOW - DAY) };
    for (const w of candidates) if (w.id !== 'due') srsMap[w.id] = {};
    const picked = selectEndlessWords({
      candidates,
      srsMap,
      now: NOW,
      sessionStartMs: SESSION,
      count: 3,
    });
    expect(idsOf(picked)).toEqual(['due', 'due', 'due']);
  });

  it('does not mutate inputs, dedupes by id, and is deterministic', () => {
    const first = word('w1');
    const dup = { id: 'w1', tag: 'second' };
    const candidates = [first, dup, word('n1')];
    const snapshot = candidates.map((w) => w.id);
    const srsMap = { w1: learned(NOW - 2 * DAY) };
    const history = [{ id: 'other', isNew: false, extra: 1 }];
    const args = {
      candidates,
      srsMap,
      now: NOW,
      sessionStartMs: SESSION,
      history,
      count: 3,
    };
    const a = selectEndlessWords(args);
    const b = selectEndlessWords(args);
    expect(idsOf(a)).toEqual(idsOf(b));
    expect(a[0]).toBe(first);
    expect(candidates.map((w) => w.id)).toEqual(snapshot);
    expect(history).toEqual([{ id: 'other', isNew: false, extra: 1 }]);
    expect(srsMap.w1.recall.nextReview).toBe(NOW - 2 * DAY);
    // Queued-but-not-yet-written fresh stays fresh, and cooldown still hides it.
    // Pad the pool so the cooldown stays 8 (it shrinks to pool size − 1).
    const pads = Array.from({ length: 8 }, (_, i) => `pad${i}`);
    const hidden = selectEndlessWords({
      candidates: words(['queued', 'otherFresh', ...pads]),
      srsMap: Object.fromEntries(pads.map((id) => [id, {}])),
      now: NOW,
      sessionStartMs: SESSION,
      history: [
        { id: 'queued', isNew: true },
        { id: 'r1', isNew: false },
        { id: 'r2', isNew: false },
        { id: 'r3', isNew: false },
        { id: 'r4', isNew: false },
      ],
      count: 1,
    });
    expect(hidden[0].id).toBe('otherFresh');
  });
});

describe('skills scope', () => {
  // Recall is scheduled ahead; writing carries the older debt. Unscoped ranking
  // follows writing. A recall-only sitting must not.
  const recallNext = NOW + 3 * DAY;
  const writingNext = NOW - 50 * DAY;
  const split = {
    introduced: true,
    lastSeen: NOW - DAY,
    recall: { repetitions: 2, interval: 4, easeFactor: 2.5, nextReview: recallNext, lastSeen: NOW - DAY },
    writing: { repetitions: 3, interval: 10, easeFactor: 2.5, nextReview: writingNext, lastSeen: writingNext },
  };

  it('classifies from the named tracks and reports that track\'s due date', () => {
    const ctx = { now: NOW, sessionStartMs: 0 };
    expect(classifyEndlessWord(split, ctx)).toBe('overdue');
    expect(classifyEndlessWord(split, { ...ctx, skills: ['recall'] })).toBe('later');
    expect(endlessDueAt(split, ['recall'])).toBe(recallNext);
  });

  it('is met when none of the in-scope tracks were started', () => {
    const writingOnly = {
      introduced: true,
      lastSeen: NOW - DAY,
      writing: { repetitions: 2, interval: 4, easeFactor: 2.5, nextReview: NOW - DAY, lastSeen: NOW - DAY },
    };
    expect(classifyEndlessWord(writingOnly, {
      now: NOW, sessionStartMs: 0, skills: ['recall'],
    })).toBe('met');
  });

  it('picks recall debt ahead of an older writing-only word when scoped to recall', () => {
    const srsMap = {
      recallDue: learned(NOW - DAY),
      writingDue: {
        introduced: true,
        lastSeen: NOW - DAY,
        writing: { repetitions: 2, interval: 8, easeFactor: 2.5, nextReview: NOW - 50 * DAY, lastSeen: NOW - 50 * DAY },
      },
    };
    // writingDue leads the candidate list so input order cannot fake the recall-first result.
    const candidates = words(['writingDue', 'recallDue']);
    const args = {
      candidates, srsMap, now: NOW, sessionStartMs: 0, count: 2, allowNew: false,
    };
    expect(idsOf(selectEndlessWords({ ...args, skills: ['recall'] }))).toEqual(['recallDue', 'writingDue']);
    expect(idsOf(selectEndlessWords(args))).toEqual(['writingDue', 'recallDue']);
  });

  it('falls back to every track when skills is empty or unknown', () => {
    const ctx = { now: NOW, sessionStartMs: 0 };
    expect(classifyEndlessWord(split, { ...ctx, skills: [] })).toBe('overdue');
    expect(classifyEndlessWord(split, { ...ctx, skills: ['not-a-track'] })).toBe('overdue');
    expect(endlessDueAt(split, [])).toBe(writingNext);
    expect(endlessDueAt(split, ['not-a-track'])).toBe(endlessDueAt(split));

    const srsMap = {
      recallDue: learned(NOW - DAY),
      writingDue: split,
    };
    const args = {
      candidates: words(['writingDue', 'recallDue']),
      srsMap,
      now: NOW,
      sessionStartMs: 0,
      count: 1,
      allowNew: false,
    };
    const open = idsOf(selectEndlessWords(args));
    expect(idsOf(selectEndlessWords({ ...args, skills: [] }))).toEqual(open);
    expect(idsOf(selectEndlessWords({ ...args, skills: ['not-a-track'] }))).toEqual(open);
    expect(open).toEqual(['writingDue']);
  });
});
