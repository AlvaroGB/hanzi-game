// Smart Mix + Endless: top-ups arrive 3 cards at a time (Study.jsx growEndlessPool).
// They used to skip mini-batching entirely, so once the opening batches ran out the
// session switched drill almost every card. Top-ups must continue the current run.
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { pickPool } from './Study.jsx';
import { endlessTailOf } from './batchMix.js';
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

// Mirrors Study.jsx growEndlessPool for a Smart Mix (no focus) sitting.
function endlessSession(srsMap, topUps) {
  // Returns only the Endless top-ups: the opening pool is batched by batchSession (batchMix.test.js).
  const start = Date.now();
  let pool = pickPool([1, 2], srsMap, 12).filter((c) => c.mode !== 'bloom-taste');
  const opening = pool.length;
  for (let k = 0; k < topUps; k++) {
    const history = pool.map((c) => ({ id: c.word.id, isNew: false }));
    const batch = pickPool([1, 2], srsMap, 3, null, false, null, null, false, {
      endless: { history, sessionStartMs: start, count: 3, tail: endlessTailOf(pool) },
    });
    if (!batch.length) break;
    pool = [...pool, ...batch];
  }
  return pool.slice(opening);
}

describe('Smart Mix Endless top-ups keep drills in blocks', () => {
  beforeAll(async () => { await ensureFullVocab(); await preloadSentenceVocab(); });
  beforeEach(() => { try { localStorage.clear(); } catch { /* */ } });

  it('does not switch drill more often than block boundaries allow', () => {
    const srsMap = srsFor(250);
    let switches = 0; let cards = 0;
    for (let t = 0; t < 12; t++) {
      const pool = endlessSession(srsMap, 14).filter((c) => srsMap[c.word.id]);
      cards += pool.length;
      pool.forEach((c, i) => { if (i > 0 && c.mode !== pool[i - 1].mode) switches += 1; });
    }
    // Blocks of 3–5 plus the odd one-card cameo (writing / tone) (and cards the schedule
    // can't re-skin) → ~0.5 switches per card here. Card-by-card interleaving (the bug)
    // measured 0.82–0.96.
    expect(switches / cards).toBeLessThan(0.68);
  }, 120000);
});
