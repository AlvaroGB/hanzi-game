/* @vitest-environment jsdom */
// Aimed, skill, and weak Endless top-ups go through pickPool's live
// options.endless branch. A single-skill sitting ranks only the tracks it grades
// (Recall word → recall via modeToSkill), so the queue moves instead of
// redrawing the same frozen top-N.
import { describe, expect, it } from 'vitest';

import { canRenderStudyMode, modeToSkill, pickPool } from './Study.jsx';
import { weakIds } from './data.js';
import { ALL_VOCAB as vocab } from '../constants/vocabData.js';

const DAY = 86400000;
const now = Date.now();
const hskLevels = [1, 2];

const seededWords = vocab.filter((v) => v.hsk <= 2).slice(0, 300);
const srsMap = {};
seededWords.forEach((w, i) => {
  const entry = {
    introduced: true,
    everCorrect: true,
    lastSeen: now - DAY,
    recall: {
      repetitions: 3,
      interval: 5,
      easeFactor: 2.5,
      nextReview: now + ((i % 30) - 5) * DAY,
      lastSeen: now - 6 * DAY,
    },
  };
  if (i % 2 === 1) {
    entry.reading = {
      repetitions: 3,
      interval: 5,
      easeFactor: 2.5,
      nextReview: now + (i % 9) * DAY,
      lastSeen: now - 6 * DAY,
    };
  }
  if (i < 12) {
    entry.writing = {
      repetitions: 3,
      interval: 5,
      easeFactor: 2.5,
      nextReview: now - (60 - i) * DAY,
      lastSeen: now - (60 - i) * DAY,
    };
  }
  srsMap[w.id] = entry;
});
const seededIds = new Set(Object.keys(srsMap));

function gradeShown(live, card) {
  const skill = modeToSkill(card.mode);
  const seen = Date.now();
  const entry = live[card.word.id] || { introduced: true, everCorrect: true };
  const prev = entry[skill] && typeof entry[skill] === 'object'
    ? entry[skill]
    : { repetitions: 0, interval: 0, easeFactor: 2.5, nextReview: 0, lastSeen: 0 };
  entry[skill] = {
    ...prev,
    repetitions: (prev.repetitions || 0) + 1,
    nextReview: seen + 6 * DAY,
    lastSeen: seen,
  };
  entry.lastSeen = seen;
  live[card.word.id] = entry;
}

// Opening draw is the legacy frozen pick. Later chunks are live Endless top-ups,
// taken when two or fewer queued cards remain, same shape as growEndlessPool.
function simulateEndless({ focusSkill = null, focusDrill = null, cards = 40, weakOnly = false, map = null } = {}) {
  const source = map || srsMap;
  const frozen = structuredClone(source);
  const live = structuredClone(source);
  const pool = pickPool(hskLevels, frozen, 10, focusSkill, weakOnly, null, focusDrill, false, {});
  const shown = [];
  let idx = 0;
  let guard = 0;
  while (shown.length < cards && guard < 80) {
    guard += 1;
    if (pool.length - idx <= 2) {
      const batch = pickPool(hskLevels, live, 3, focusSkill, weakOnly, null, focusDrill, false, {
        endless: {
          history: pool.map((c) => ({ id: c.word.id, isNew: false })),
          sessionStartMs: now - 60000,
          count: 3,
        },
      });
      if (!batch.length) break;
      pool.push(...batch);
    }
    if (idx >= pool.length) break;
    const card = pool[idx];
    idx += 1;
    shown.push(card);
    gradeShown(live, card);
  }
  return shown;
}

describe('pickPool — aimed and weak Endless', () => {
  it('Recall word keeps dealing recall-produce cards from the seeded bank', () => {
    expect(seededWords.length).toBe(300);
    const shown = simulateEndless({ focusDrill: 'recall-produce', cards: 40 });
    expect(shown).toHaveLength(40);
    const ids = shown.map((c) => c.word.id);
    expect(new Set(ids).size).toBeGreaterThan(30);
    expect(shown.every((c) => c.mode === 'recall-produce')).toBe(true);
    expect(ids.every((id) => seededIds.has(id))).toBe(true);
  });

  it('Recall word first top-up is recall-overdue, soonest first, outside cooldown', () => {
    const frozen = structuredClone(srsMap);
    const live = structuredClone(srsMap);
    const initial = pickPool(hskLevels, frozen, 10, null, false, null, 'recall-produce', false, {});
    const history = initial.map((c) => ({ id: c.word.id, isNew: false }));
    const batch = pickPool(hskLevels, live, 3, null, false, null, 'recall-produce', false, {
      endless: {
        history,
        sessionStartMs: now - 60000,
        count: 3,
      },
    });
    expect(batch.length).toBeGreaterThan(0);
    // Every pick is recall-overdue, and outside the 8-card cooldown as it slides
    // over the history plus the picks made before it in this same chunk.
    const ids = history.map((h) => h.id);
    batch.forEach((card, i) => {
      expect(live[card.word.id].recall.nextReview).toBeLessThanOrEqual(now);
      const windowIds = new Set([...ids, ...batch.slice(0, i).map((c) => c.word.id)].slice(-8));
      expect(windowIds.has(card.word.id)).toBe(false);
    });
    // The first pick is the most recall-overdue word outside the cooldown.
    const blocked = new Set(ids.slice(-8));
    const byId = new Map(seededWords.map((w) => [w.id, w]));
    const mostOverdue = Object.keys(live)
      .filter((id) => !blocked.has(id) && live[id].recall.nextReview <= now)
      .filter((id) => canRenderStudyMode(byId.get(id), 'recall-produce', new Set()))
      .sort((a, b) => live[a].recall.nextReview - live[b].recall.nextReview)[0];
    expect(live[batch[0].word.id].recall.nextReview).toBe(live[mostOverdue].recall.nextReview);
  });

  it('legacy aimed draws resample the same frozen top-N', () => {
    const frozen = structuredClone(srsMap);
    const ids = new Set();
    for (let n = 0; n < 3; n++) {
      for (const card of pickPool(hskLevels, frozen, 12, null, false, null, 'recall-produce', false, {})) {
        ids.add(card.word.id);
      }
    }
    expect(ids.size).toBeLessThanOrEqual(12);
  });

  it('a recall skill launch spreads past the opening handful', () => {
    const shown = simulateEndless({ focusSkill: 'recall', cards: 40 });
    expect(shown).toHaveLength(40);
    expect(new Set(shown.map((c) => c.word.id)).size).toBeGreaterThan(30);
  });

  it('weak-words endless stays inside weakIds', () => {
    const map = structuredClone(srsMap);
    // Seed ease is healthy, so nothing is struggling until a few tracks are.
    for (const id of Object.keys(map).slice(0, 12)) {
      map[id].recall = { ...map[id].recall, easeFactor: 1.2, repetitions: 4 };
    }
    const weak = new Set(weakIds(map));
    expect(weak.size).toBeGreaterThan(0);
    const shown = simulateEndless({ weakOnly: true, map, cards: 40 });
    expect(shown.length).toBeGreaterThan(0);
    expect(shown.every((c) => weak.has(c.word.id))).toBe(true);
  });
});
