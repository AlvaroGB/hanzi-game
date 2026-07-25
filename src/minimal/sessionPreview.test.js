import { describe, it, expect } from 'vitest';
import { previewSessionWords } from './sessionPreview.js';
import { VOCAB_BY_ID } from '../constants/vocabData.js';

// Real in-scope (HSK 1–3) vocab ids grouped by level, so fixtures use ids the
// dictionary actually knows (the preview filters to VOCAB_BY_ID + allowed levels).
const idsByHsk = { 1: [], 2: [], 3: [] };
for (const id of Object.keys(VOCAB_BY_ID)) {
  const h = VOCAB_BY_ID[id].hsk;
  if (idsByHsk[h]) idsByHsk[h].push(id);
}
const HSK1 = idsByHsk[1];
const HSK3 = idsByHsk[3];

// One SM-2 skill track.
const track = (repetitions = 0, nextReview = 0) =>
  ({ interval: 0, repetitions, easeFactor: 2.5, nextReview, lastSeen: nextReview ? 1 : 0 });

// A full multi-skill entry with per-skill overrides — mirrors the live save shape.
const entry = (over = {}) => ({
  recall: track(), reading: track(), listening: track(),
  production: track(), phonetics: track(), writing: track(),
  lastSeen: 0, ...over,
});

const DAY = 86400000;

describe('previewSessionWords', () => {
  it('returns [] for an empty / missing / fresh map', () => {
    expect(previewSessionWords({}, null)).toEqual([]);
    expect(previewSessionWords(null, null)).toEqual([]);
    expect(previewSessionWords(undefined, null)).toEqual([]);
    // A word that has been seen but never graded (all tracks reps 0) carries no
    // schedule → excluded, exactly as pickPool excludes it from studiedWithDue.
    expect(previewSessionWords({ [HSK1[0]]: entry({ lastSeen: 1 }) }, null)).toEqual([]);
  });

  it('orders most-overdue / soonest-scheduled first', () => {
    const now = Date.now();
    const srsMap = {
      [HSK1[0]]: entry({ recall: track(3, now + 2 * DAY) }),  // due in 2 days
      [HSK1[1]]: entry({ recall: track(3, now - 5 * DAY) }),  // overdue 5 days
      [HSK1[2]]: entry({ recall: track(3, now + 1 * DAY) }),  // due in 1 day
    };
    const out = previewSessionWords(srsMap, null, 5);
    expect(out.map((w) => w.id)).toEqual([HSK1[1], HSK1[2], HSK1[0]]);
    expect(out[0]).toMatchObject({ id: HSK1[1], hanzi: VOCAB_BY_ID[HSK1[1]].hanzi });
  });

  it('takes the soonest track across the six skills (dueScore parity)', () => {
    const now = Date.now();
    const srsMap = {
      // recall far out, but listening is imminent → word ranks by listening.
      [HSK1[0]]: entry({ recall: track(3, now + 30 * DAY), listening: track(3, now + 1 * DAY) }),
      [HSK1[1]]: entry({ recall: track(3, now + 10 * DAY) }),
    };
    const out = previewSessionWords(srsMap, null, 5);
    expect(out.map((w) => w.id)).toEqual([HSK1[0], HSK1[1]]);
    expect(out[0].due).toBe(now + 1 * DAY);
  });

  it('respects the limit', () => {
    const now = Date.now();
    const srsMap = {};
    for (let i = 0; i < 8; i++) srsMap[HSK1[i]] = entry({ recall: track(3, now - i * DAY) });
    expect(previewSessionWords(srsMap, null, 3)).toHaveLength(3);
    expect(previewSessionWords(srsMap, null, 0)).toEqual([]);
  });

  it('filters to allowed HSK levels (an HSK-3 word is excluded when only HSK 1 is allowed)', () => {
    const now = Date.now();
    const srsMap = {
      [HSK1[0]]: entry({ recall: track(3, now - 1 * DAY) }),
      [HSK3[0]]: entry({ recall: track(3, now - 10 * DAY) }), // more overdue, but out of level
    };
    // hskLevels [1] → only HSK 1 allowed regardless of paywall.
    const out = previewSessionWords(srsMap, [1], 5);
    expect(out.map((w) => w.id)).toEqual([HSK1[0]]);
  });

  it('is stable across repeated calls (no reshuffle) and does not mutate the map', () => {
    const now = Date.now();
    const srsMap = {
      [HSK1[0]]: entry({ recall: track(3, now - 1 * DAY) }),
      [HSK1[1]]: entry({ reading: track(3, now - 3 * DAY) }),
      [HSK1[2]]: entry({ listening: track(3, now + 2 * DAY) }),
    };
    const frozen = JSON.parse(JSON.stringify(srsMap));
    const a = previewSessionWords(srsMap, null, 5);
    const b = previewSessionWords(srsMap, null, 5);
    expect(a).toEqual(b);
    expect(a.map((w) => w.id)).toEqual([HSK1[1], HSK1[0], HSK1[2]]);
    // No mutation of the input snapshot.
    expect(srsMap).toEqual(frozen);
  });

  it('never throws on garbage entries', () => {
    const srsMap = {
      [HSK1[0]]: null,
      [HSK1[1]]: 'nope',
      __stale_id_not_in_dict__: entry({ recall: track(3, Date.now()) }),
      [HSK1[2]]: entry({ recall: track(3, Date.now() - DAY) }),
    };
    const out = previewSessionWords(srsMap, null, 5);
    expect(out.map((w) => w.id)).toEqual([HSK1[2]]);
  });
});
