// Smart Mix + Endless must keep drills in same-drill blocks (Álvaro's rule: never
// interleave drill types card by card). Endless refills a few cards at a time
// (Study.jsx growEndlessPool); the queue is regrouped as it grows (regroupUnseen).
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { pickPool, modeToSkill } from './Study.jsx';
import { regroupUnseen, ENDLESS_HEADROOM_MIXED } from './batchMix.js';
import { preloadSentenceVocab } from '../utils/sentenceVocab.js';
import { ensureFullVocab, ALL_VOCAB } from '../constants/vocabData.js';

const DAY = 86400000;
function srsFor(n) {
  const now = Date.now();
  const map = {};
  const skills = ['recall', 'reading', 'listening', 'production', 'phonetics', 'writing'];
  ALL_VOCAB.filter((v) => v.hsk <= 2).slice(0, n).forEach((w, i) => {
    const e = { introduced: true, everCorrect: true, lastSeen: now - 3 * DAY };
    skills.forEach((s, j) => {
      e[s] = { repetitions: 2, interval: 3, easeFactor: 2.5, nextReview: (i + j) % 3 === 0 ? now - 2 * DAY : now + 5 * DAY, lastSeen: now - 3 * DAY };
    });
    map[w.id] = e;
  });
  return map;
}

// Mirrors Study.jsx: opening pool, then growEndlessPool whenever <= headroom cards
// are left unseen, with the learner advancing one card at a time.
function endlessSession(srsMap, shownTarget, { regroup = true } = {}) {
  const start = Date.now();
  const pool = pickPool([1, 2], srsMap, 12).filter((c) => c.mode !== 'bloom-taste');
  let queue = pool;
  const opening = queue.length;
  let idx = 0;
  while (idx < shownTarget + opening) {
    if (queue.length - idx <= ENDLESS_HEADROOM_MIXED) {
      const history = queue.map((c) => ({ id: c.word.id, isNew: false }));
      const batch = pickPool([1, 2], srsMap, 3, null, false, null, null, false, {
        endless: { history, sessionStartMs: start, count: 3 },
      });
      if (!batch.length) break;
      const grown = [...queue, ...batch];
      queue = regroup ? regroupUnseen(grown, idx + 1, { skillOf: modeToSkill }) : grown;
    }
    idx += 1;
  }
  return { cards: queue.slice(opening, idx), opening };
}

function runsOf(cards) {
  const runs = [];
  cards.forEach((c, i) => {
    if (i > 0 && c.mode === cards[i - 1].mode) runs[runs.length - 1] += 1;
    else runs.push(1);
  });
  return runs;
}

describe('Smart Mix Endless keeps drills in same-drill blocks', () => {
  beforeAll(async () => { await ensureFullVocab(); await preloadSentenceVocab(); });
  beforeEach(() => { try { localStorage.clear(); } catch { /* */ } });

  it('does not switch drill more often than block boundaries allow', () => {
    const srsMap = srsFor(250);
    let cards = 0; let switches = 0; let inBlocks = 0;
    for (let t = 0; t < 12; t++) {
      const { cards: shown } = endlessSession(srsMap, 60);
      const graded = shown.filter((c) => srsMap[c.word.id]);
      const runs = runsOf(graded);
      cards += graded.length;
      switches += runs.length - 1;
      inBlocks += runs.filter((n) => n >= 3).reduce((a, b) => a + b, 0);
    }
    // Blocks of 4–6 → about one switch per 5 cards; allow for one-card cameos
    // (writing / tone) and for words whose due skills can't join the block.
    expect(switches / cards).toBeLessThan(0.22);
    // Most cards sit in a run of 3+ of the same drill.
    expect(inBlocks / cards).toBeGreaterThan(0.88);
  }, 180000);

  it('the same session WITHOUT regrouping interleaves (guards the metric itself)', () => {
    const srsMap = srsFor(250);
    let cards = 0; let switches = 0;
    for (let t = 0; t < 6; t++) {
      const { cards: shown } = endlessSession(srsMap, 60, { regroup: false });
      const graded = shown.filter((c) => srsMap[c.word.id]);
      cards += graded.length;
      switches += runsOf(graded).length - 1;
    }
    expect(switches / cards).toBeGreaterThan(0.6);
  }, 180000);
});

describe('regroupUnseen', () => {
  const card = (id, mode, alts = [mode]) => ({ word: { id }, mode, endlessAlts: alts });
  const skillOf = (m) => m;
  it('keeps every card, pinned cards in place, and the seen part untouched', () => {
    const pool = [
      card('a', 'recall'), card('b', 'cloze'),
      card('c', 'reading'), card('d', 'recall'), { ...card('e', 'listening'), endlessFixed: true },
      card('f', 'reading'), card('d', 'dictation'), card('g', 'recall'), card('h', 'reading'),
      { word: { id: 'bloom' }, mode: 'bloom-taste' },
    ];
    const out = regroupUnseen(pool, 2, { skillOf });
    expect(out).toHaveLength(pool.length);
    expect(out.slice(0, 2)).toEqual(pool.slice(0, 2));
    expect(out[4]).toBe(pool[4]);            // teach card pinned
    expect(out[6]).toBe(pool[6]);            // return of 'd' pinned
    expect(out[9]).toBe(pool[9]);            // bloom pinned
    expect(out.map((c) => c.word.id).sort()).toEqual(pool.map((c) => c.word.id).sort());
  });
});
