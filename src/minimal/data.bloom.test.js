import { describe, it, expect, vi, beforeEach } from 'vitest';
import { newMultiSrsEntry } from '../utils/srs.js';
import { VOCAB_BY_ID } from '../constants/vocabData.js';

// creditBloomExposure is thin glue over the pure applyExposureCredit (unit-tested
// in srs.test.js). Here we lock the GLUE: which words it selects, and that it
// never fabricates state for unknown/ambiguous words. We mock persistence
// (node has no localStorage) and segmentation (so we control the token stream
// without coupling to real vocab surface forms — but ids must be real & in-scope
// so the inScope guard passes).
const h = vi.hoisted(() => ({
  store: { srsMap: {}, stats: {}, hskLevels: [1] },
  saved: { map: null, calls: 0 },
  tokens: { list: [] },
}));

vi.mock('../utils/saveLoad.js', () => ({
  loadGame: () => h.store,
  saveGame: (srsMap) => { h.saved.map = srsMap; h.saved.calls += 1; },
  defaultStats: () => ({}),
}));

vi.mock('../utils/segmentSentence.js', () => ({
  segmentSentence: () => h.tokens.list,
}));

const { creditBloomExposure } = await import('./data.js');

// Two real in-scope (HSK 1–3) ids to satisfy inScope; a third for the seed.
const IN_SCOPE = Object.keys(VOCAB_BY_ID).filter((id) => {
  const v = VOCAB_BY_ID[id];
  return v.hsk >= 1 && v.hsk <= 3;
});
const [ID_A, ID_B, ID_SEED] = IN_SCOPE;

// A studied word whose reading track has been graded (so it earns a real slide).
function studiedReading() {
  const e = newMultiSrsEntry();
  const now = Date.now();
  e.reading.repetitions = 3;
  e.reading.interval = 4;
  e.reading.easeFactor = 2.5;
  e.reading.lastSeen = now - 10 * 86400000;
  e.reading.nextReview = now + 4 * 86400000; // due in the future
  e.recall.repetitions = 2;
  e.lastSeen = now - 10 * 86400000;
  return e;
}

const wordTok = (...ids) => ({ text: 'x', type: 'word', vocabIds: ids });

beforeEach(() => {
  h.store.srsMap = {};
  h.tokens.list = [];
  h.saved.map = null;
  h.saved.calls = 0;
});

describe('creditBloomExposure', () => {
  it('credits a known, unambiguous incidental word on its reading track', () => {
    h.store.srsMap = { [ID_A]: studiedReading() };
    const beforeNext = h.store.srsMap[ID_A].reading.nextReview;
    h.tokens.list = [wordTok(ID_A)];

    const credited = creditBloomExposure('句子');
    expect(credited).toEqual([ID_A]);
    const after = h.saved.map[ID_A];
    expect(after.reading.repetitions).toBe(3);            // reps untouched (no mastery inflation)
    expect(after.reading.nextReview).toBeGreaterThan(beforeNext); // due-date slid later
    expect(after.reading.lastSeen).toBeGreaterThan(0);    // exposure recorded
  });

  it('excludes the seed (it gets the stronger production credit elsewhere)', () => {
    h.store.srsMap = { [ID_SEED]: studiedReading(), [ID_A]: studiedReading() };
    h.tokens.list = [wordTok(ID_SEED), wordTok(ID_A)];

    const credited = creditBloomExposure('句子', new Set([ID_SEED]));
    expect(credited).toEqual([ID_A]);
    expect(ID_SEED in h.saved.map).toBe(true); // still present…
    // …but the seed's reading track is byte-identical to before (untouched)
    expect(h.saved.map[ID_SEED].reading.lastSeen).toBe(h.store.srsMap[ID_SEED].reading.lastSeen);
  });

  it('skips ambiguous (multi-meaning) tokens — never guesses a sense', () => {
    h.store.srsMap = { [ID_A]: studiedReading(), [ID_B]: studiedReading() };
    h.tokens.list = [wordTok(ID_A, ID_B)]; // one surface form, two senses

    const credited = creditBloomExposure('句子');
    expect(credited).toEqual([]);
    expect(h.saved.calls).toBe(0); // nothing credited → no write
  });

  it('creates NO state for an unknown / never-studied word', () => {
    const fresh = newMultiSrsEntry(); // all reps 0 → not studied
    h.store.srsMap = { [ID_A]: studiedReading(), [ID_B]: fresh };
    h.tokens.list = [wordTok(ID_A), wordTok(ID_B)];

    const credited = creditBloomExposure('句子');
    expect(credited).toEqual([ID_A]);          // only the known word
    expect(h.saved.map[ID_B]).toBe(fresh);     // unknown word untouched (same reference)
    expect(h.saved.map[ID_B].reading.lastSeen).toBe(0);
  });

  it('is a no-op (no save) when the sentence has no known words', () => {
    h.store.srsMap = { [ID_A]: newMultiSrsEntry() }; // introduced but not studied
    h.tokens.list = [wordTok(ID_A)];

    expect(creditBloomExposure('句子')).toEqual([]);
    expect(h.saved.calls).toBe(0);
  });

  it('handles empty / falsy input without throwing or saving', () => {
    expect(creditBloomExposure('')).toEqual([]);
    expect(creditBloomExposure(null)).toEqual([]);
    expect(h.saved.calls).toBe(0);
  });
});
