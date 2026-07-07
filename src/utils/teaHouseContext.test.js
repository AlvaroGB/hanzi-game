import { describe, it, expect } from 'vitest';
import { buildVocabContext, detectProducedWords } from './teaHouseContext.js';
import { VOCAB_BY_ID } from '../constants/vocabData.js';

// Pick a few real vocab ids by hanzi for realistic fixtures.
const idOf = (hanzi) => Object.keys(VOCAB_BY_ID).find(id => VOCAB_BY_ID[id]?.hanzi === hanzi);

const now = Date.now();
const skill = ({ interval = 5, ease = 2.5, seen = now } = {}) =>
  ({ interval, repetitions: 2, easeFactor: ease, nextReview: now + interval * 86400000, lastSeen: seen });

// A fully-studied, mature entry across all six skills.
const matureEntry = () => ({
  recall: skill({ interval: 10 }), reading: skill({ interval: 10 }), listening: skill({ interval: 10 }),
  production: skill({ interval: 8 }), phonetics: skill({ interval: 8 }), writing: skill({ interval: 8 }),
  lastSeen: now,
});
// Recognised but never produced (production never seen).
const recognizeOnly = () => ({
  recall: skill({ interval: 10 }), reading: skill({ interval: 10 }), listening: skill({ interval: 10 }),
  production: { interval: 0, repetitions: 0, easeFactor: 2.5, nextReview: now, lastSeen: 0 },
  phonetics: skill(), writing: skill(), lastSeen: now,
});
// Struggling (low ease).
const weakEntry = () => ({
  recall: skill({ ease: 1.6, interval: 2 }), reading: skill({ ease: 1.6, interval: 2 }),
  listening: skill({ ease: 1.6, interval: 2 }), production: skill({ ease: 1.6, interval: 2 }),
  phonetics: skill({ ease: 1.6 }), writing: skill({ ease: 1.6 }), lastSeen: now,
});

describe('buildVocabContext', () => {
  it('reports studied words, meanings-by-id and per-dimension counts', () => {
    const hao = idOf('好'), ni = idOf('你'), chi = idOf('吃');
    const srsMap = { [hao]: matureEntry(), [ni]: recognizeOnly(), [chi]: weakEntry() };
    const ctx = buildVocabContext(srsMap);

    expect(ctx.studiedCount).toBe(3);
    expect(ctx.knownWords).toEqual(expect.arrayContaining(['好', '你', '吃']));
    // 好 is mature in all six dimensions; counts reflect that
    expect(ctx.knownBySkill.listening).toBeGreaterThanOrEqual(2); // 好 + 你 mature in listening
    expect(ctx.knownBySkill.production).toBeGreaterThanOrEqual(1); // 好 produced
  });

  it('separates production-ready from recognise-only words', () => {
    const hao = idOf('好'), ni = idOf('你');
    const ctx = buildVocabContext({ [hao]: matureEntry(), [ni]: recognizeOnly() });
    expect(ctx.productionReady).toContain('好');
    expect(ctx.productionReady).not.toContain('你');
    expect(ctx.recognizeNotProduce).toContain('你');
  });

  it('flags weak words for reinforcement', () => {
    const chi = idOf('吃');
    const ctx = buildVocabContext({ [chi]: weakEntry() });
    expect(ctx.weakWords).toContain('吃');
  });

  it('ignores unstudied entries and unknown ids', () => {
    const hao = idOf('好');
    const srsMap = {
      [hao]: matureEntry(),
      'not_a_real_id_xyz': matureEntry(),
      'unseen': { ...matureEntry(), lastSeen: 0, recall: { ...matureEntry().recall, lastSeen: 0 } },
    };
    const ctx = buildVocabContext(srsMap);
    expect(ctx.knownWords).toEqual(['好']);
  });

  it('passes through student facts', () => {
    const ctx = buildVocabContext({}, { studentFacts: ['lives in Madrid'] });
    expect(ctx.studentFacts).toEqual(['lives in Madrid']);
    expect(ctx.studiedCount).toBe(0);
  });

  describe('todaysWords', () => {
    const startOfToday = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime(); };
    const twoDaysAgo = now - 2 * 86400000;

    // An entry studied `seen` ms ago with `reps` successful reps on every track.
    const entryAt = (seen, reps) => {
      const c = { interval: 5, repetitions: reps, easeFactor: 2.5, nextReview: seen, lastSeen: seen };
      return {
        recall: { ...c }, reading: { ...c }, listening: { ...c },
        production: { ...c }, phonetics: { ...c }, writing: { ...c }, lastSeen: seen,
      };
    };

    it('includes words studied today and excludes older ones', () => {
      const hao = idOf('好'), ni = idOf('你');
      const ctx = buildVocabContext({
        [hao]: entryAt(startOfToday() + 60000, 3),   // today
        [ni]: entryAt(twoDaysAgo, 3),                // two days ago
      });
      expect(ctx.todaysWords).toContain('好');
      expect(ctx.todaysWords).not.toContain('你');
    });

    it('ranks freshly-introduced (fewer reps) ahead of merely-reviewed today', () => {
      const hao = idOf('好'), ni = idOf('你'), chi = idOf('吃');
      const t = startOfToday() + 60000;
      const ctx = buildVocabContext({
        [hao]: entryAt(t, 12),  // reviewed today, mature (many reps)
        [ni]: entryAt(t, 1),    // introduced today (fewest reps) → should sort first
        [chi]: entryAt(t, 5),   // middle
      });
      expect(ctx.todaysWords[0]).toBe('你');
      expect(ctx.todaysWords.indexOf('吃')).toBeLessThan(ctx.todaysWords.indexOf('好'));
    });

    it('caps the slice at 10 words', () => {
      const t = startOfToday() + 60000;
      // Take the first 12 real vocab ids and mark them all studied today.
      const ids = Object.keys(VOCAB_BY_ID).slice(0, 12);
      const srsMap = {};
      ids.forEach((id, i) => { srsMap[id] = entryAt(t, i + 1); });
      const ctx = buildVocabContext(srsMap);
      expect(ctx.todaysWords.length).toBe(10);
    });

    it('is an empty array when nothing was studied today', () => {
      const hao = idOf('好');
      const ctx = buildVocabContext({ [hao]: entryAt(twoDaysAgo, 4) });
      expect(ctx.todaysWords).toEqual([]);
    });

    it('is empty for a learner with no study history', () => {
      expect(buildVocabContext({}).todaysWords).toEqual([]);
    });
  });
});

describe('detectProducedWords', () => {
  it('finds known words present in the user utterance', () => {
    const hao = idOf('好'), chi = idOf('吃');
    const produced = detectProducedWords('我很好，想吃饭', { [hao]: {}, [chi]: {} });
    expect(produced).toEqual(expect.arrayContaining([hao, chi]));
  });
});
