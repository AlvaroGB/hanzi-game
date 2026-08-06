/* @vitest-environment jsdom */
import { afterEach, describe, expect, it } from 'vitest';
import {
  markKnownMeaning,
  scrubSoftKnownMeanings,
  discoveredBreakdown,
  isWordSeen,
  isSoftKnownMeaning,
} from './data.js';
import { loadGame, saveGame, defaultStats } from '../utils/saveLoad.js';
import { newMultiSrsEntry } from '../utils/srs.js';
import { VOCAB_BY_ID } from '../constants/vocabData.js';

afterEach(() => {
  try { localStorage.clear(); } catch { /* */ }
});

function hsk1Ids(n = 3) {
  return Object.keys(VOCAB_BY_ID).filter((k) => VOCAB_BY_ID[k].hsk === 1).slice(0, n);
}

describe('scrubSoftKnownMeanings', () => {
  it('removes recent markKnown soft marks but keeps studied words', () => {
    const [a, b, c] = hsk1Ids(3);
    markKnownMeaning(a);
    markKnownMeaning(b);
    expect(isSoftKnownMeaning(loadGame().srsMap[a])).toBe(true);

    const studied = newMultiSrsEntry();
    studied.everCorrect = true;
    studied.introduced = true;
    studied.recall.repetitions = 2;
    studied.recall.lastSeen = Date.now();
    const save = loadGame();
    saveGame({ ...save.srsMap, [c]: studied }, save.stats || defaultStats(), save.hskLevels);

    const before = discoveredBreakdown(loadGame().srsMap);
    expect(before.softIntroduced).toBeGreaterThanOrEqual(2);

    const { removed, ids } = scrubSoftKnownMeanings({ sinceMs: Date.now() - 60_000 });
    expect(removed).toBeGreaterThanOrEqual(2);
    expect(ids).toEqual(expect.arrayContaining([a, b]));
    expect(loadGame().srsMap[a]).toBeUndefined();
    expect(loadGame().srsMap[b]).toBeUndefined();
    expect(isWordSeen(loadGame().srsMap[c])).toBe(true);
    expect(loadGame().srsMap[c]?.everCorrect).toBe(true);
  });

  it('leaves older soft marks when cutoff is recent', () => {
    const [a] = hsk1Ids(1);
    markKnownMeaning(a);
    const save = loadGame();
    const entry = {
      ...save.srsMap[a],
      recall: { ...save.srsMap[a].recall, lastSeen: Date.now() - 10 * 864e5 },
      lastSeen: Date.now() - 10 * 864e5,
    };
    saveGame({ ...save.srsMap, [a]: entry }, save.stats, save.hskLevels, { replaceSrsMap: true });

    const { removed } = scrubSoftKnownMeanings({ sinceMs: Date.now() - 48 * 3600 * 1000 });
    expect(removed).toBe(0);
    expect(isWordSeen(loadGame().srsMap[a])).toBe(true);
  });
});
