/* @vitest-environment jsdom */
// Live Endless wiring: pickPool({ endless }) must follow selectEndlessWords
// (schedule order, cooldown, ~1 new / 4 reviews) and leave the default blend alone.
import { describe, expect, it } from 'vitest';

import { pickPool } from './Study.jsx';
import { selectEndlessWords } from './endlessPool.js';
import { ALL_VOCAB as vocab } from '../constants/vocabData.js';
import { allowedHskLevels } from './plan.js';
import { starterIdsForLevels } from '../constants/starterWords.js';

const hsk1 = vocab.filter((v) => v.hsk === 1);
const DAY = 86400000;
const SKILL_KEYS = ['recall', 'reading', 'listening', 'production', 'phonetics', 'writing'];

function overdueCard(nextReview) {
  return {
    introduced: true,
    everCorrect: true,
    lastSeen: nextReview,
    recall: {
      repetitions: 2,
      interval: 3,
      easeFactor: 2.5,
      nextReview,
      lastSeen: nextReview,
    },
  };
}

// `words[0]` is the most overdue. Due dates are unique, so candidate index
// never decides the order among this set.
function seedOverdue(words, now = Date.now()) {
  const srsMap = {};
  words.forEach((w, i) => {
    srsMap[w.id] = overdueCard(now - (words.length - i) * DAY);
  });
  return srsMap;
}

function poolCandidates(hskLevels, srsMap) {
  const levels = new Set(allowedHskLevels(hskLevels));
  const studiedIds = new Set(Object.keys(srsMap || {}));
  return vocab.filter((v) => levels.has(v.hsk) || studiedIds.has(v.id));
}

function freshRankFor(hskLevels) {
  const starterIds = starterIdsForLevels(allowedHskLevels(hskLevels));
  const starterRank = new Map(starterIds.map((id, i) => [id, i]));
  return (w) => (starterRank.has(w.id) ? starterRank.get(w.id) : Infinity);
}

function gradePicked(srsMap, id, now) {
  const entry = srsMap[id];
  const due = now + 3 * DAY;
  if (!entry) {
    srsMap[id] = {
      introduced: true,
      lastSeen: now,
      recall: { repetitions: 1, interval: 3, easeFactor: 2.5, nextReview: due, lastSeen: now },
    };
    return;
  }
  const next = { ...entry, introduced: true, lastSeen: now };
  for (const key of SKILL_KEYS) {
    const sk = entry[key];
    if (sk && sk.repetitions > 0) {
      next[key] = { ...sk, repetitions: sk.repetitions + 1, nextReview: due, lastSeen: now };
    }
  }
  srsMap[id] = next;
}

describe('pickPool — live Endless schedule', () => {
  it('follows selectEndlessWords order, most-overdue studied word first', () => {
    const studied = hsk1.slice(0, 20);
    const srsMap = seedOverdue(studied);
    const sessionStartMs = Date.now() - 5 * 60 * 1000;
    const history = [];
    const count = 3;
    const pool = pickPool([1], srsMap, count, null, false, null, null, false, {
      endless: { history, sessionStartMs, count },
    });
    const expected = selectEndlessWords({
      candidates: poolCandidates([1], srsMap),
      srsMap,
      now: Date.now(),
      sessionStartMs,
      history,
      count,
      allowNew: true,
      freshRank: freshRankFor([1]),
    });
    expect(pool.map((c) => c.word.id)).toEqual(expected.map((w) => w.id));
    expect(pool[0].word.id).toBe(studied[0].id);
    expect(pool.map((c) => c.word.id)).toEqual(studied.slice(0, count).map((w) => w.id));
  });

  it('respects cooldown: a word in the last 8 history entries is held back', () => {
    const studied = hsk1.slice(0, 20);
    const srsMap = seedOverdue(studied);
    const sessionStartMs = Date.now() - 5 * 60 * 1000;
    // Last entry is a new card so the next pick stays on the review queue.
    const history = studied.slice(0, 8).map((w, i) => ({ id: w.id, isNew: i === 7 }));
    const pool = pickPool([1], srsMap, 1, null, false, null, null, false, {
      endless: { history, sessionStartMs, count: 1 },
    });
    expect(pool).toHaveLength(1);
    const blocked = new Set(history.map((h) => h.id));
    expect(blocked.has(pool[0].word.id)).toBe(false);
    expect(pool[0].word.id).toBe(studied[8].id);
  });

  it('simulates a live sitting: spreads reviews, honors an 8-turn gap, trickles new cards', () => {
    expect(hsk1.length).toBeGreaterThan(60);
    const studied = hsk1.slice(0, 30);
    const srsMap = seedOverdue(studied);
    const sessionStartMs = Date.now() - 60 * 1000;
    const history = [];
    const picks = [];

    for (let turn = 0; turn < 40; turn++) {
      const pool = pickPool([1], srsMap, 1, null, false, null, null, false, {
        endless: { history, sessionStartMs, count: 1 },
      });
      expect(pool).toHaveLength(1);
      const id = pool[0].word.id;
      const isNew = !srsMap[id];
      history.push({ id, isNew });
      picks.push({ id, isNew });
      gradePicked(srsMap, id, Date.now());
    }

    const ids = picks.map((p) => p.id);
    expect(new Set(ids).size).toBeGreaterThan(10);
    for (let i = 0; i + 8 <= ids.length; i++) {
      expect(new Set(ids.slice(i, i + 8)).size).toBe(8);
    }
    const newShare = picks.filter((p) => p.isNew).length / picks.length;
    expect(newShare).toBeGreaterThanOrEqual(0.15);
    expect(newShare).toBeLessThanOrEqual(0.25);
  });

  it('without options.endless still returns count cards and does not tag endlessNew', () => {
    const srsMap = seedOverdue(hsk1.slice(0, 30));
    const count = 12;
    const pool = pickPool([1], srsMap, count);
    expect(pool).toHaveLength(count);
    expect(pool.every((c) => !Object.prototype.hasOwnProperty.call(c, 'endlessNew'))).toBe(true);
  });
});
