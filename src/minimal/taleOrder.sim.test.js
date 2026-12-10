// Simulation: how many words does a learner study before each tale unlocks?
// Each Smart Mix session's brand-new words are "studied" in served order (one
// graded recall rep, and treated as kept up with so the Learning-stock governor
// never throttles intake); after every word we check which tales crossed the
// 80% threshold. Prints the unlock points and pins the improvement.
import { beforeAll, describe, expect, it } from 'vitest';
import STORIES from '../stories.json';
import { isUnlocked } from '../utils/tales.js';
import { pickPool } from './Study.jsx';
import { preloadSentenceVocab } from '../utils/sentenceVocab.js';

function simulateTaleUnlocks(levels, { maxWords = 450, tales = 8, sessionLen = 8 } = {}) {
  try { localStorage.clear(); } catch { /* */ }
  const srsMap = {};
  const now = Date.now();
  const unlocks = [];
  const open = new Set(STORIES.filter((s) => isUnlocked(s, srsMap)).map((s) => s.id));
  let studied = 0;
  let idle = 0;
  while (studied < maxWords && unlocks.length < tales && idle < 5) {
    const pool = pickPool(levels, srsMap, sessionLen);
    const fresh = pool.filter((c) => c.mode !== 'bloom-taste' && !srsMap[c.word.id]);
    if (!fresh.length) { idle += 1; continue; }
    idle = 0;
    for (const { word } of fresh) {
      if (srsMap[word.id]) continue;
      srsMap[word.id] = {
        // Kept up with reviews: the word reaches Learned, so the Learning-stock
        // governor never throttles intake and only the ORDER of new words differs.
        introduced: true, lastSeen: now, knowledgeEvidence: { learnedAt: now },
        recall: { repetitions: 1, interval: 1, easeFactor: 2.5, nextReview: now + 86400000, lastSeen: now },
      };
      studied += 1;
      for (const s of STORIES) {
        if (open.has(s.id) || !levels.includes(Number(s.hsk))) continue;
        if (isUnlocked(s, srsMap)) { open.add(s.id); unlocks.push({ id: s.id, words: studied }); }
      }
    }
  }
  return unlocks;
}

beforeAll(async () => { await preloadSentenceVocab(); });

describe('tale-led word order (simulation)', () => {
  for (const levels of [[1], [1, 2, 3]]) {
    it(`HSK ${levels.join('–')}: tales open within a few sessions of each other`, () => {
      const runs = [0, 1, 2].map(() => simulateTaleUnlocks(levels));
      console.log(`[tale-sim HSK ${levels.join('-')}]`, runs.map((r) => r.map((u) => `${u.id}@${u.words}`).join(' ')).join('\n   '));
      for (const r of runs) {
        expect(r.length).toBeGreaterThanOrEqual(6);
        // The first full (non-micro) tale opens well under the old ~330 words.
        const firstFull = r.find((u) => !u.id.startsWith('micro-'));
        expect(firstFull.words).toBeLessThan(120);
      }
    }, 120000);
  }
});
