/* @vitest-environment jsdom */
import { describe, expect, it, afterEach } from 'vitest';
import {
  markKnownMeaning,
  cycleMeaningStatus,
  isSoftKnownMeaning,
  isWordSeen,
  clearKnownMeaning,
  currentHskTarget,
  beatenHskLevels,
} from './data.js';
import { loadGame, saveGame, defaultStats } from '../utils/saveLoad.js';
import { newMultiSrsEntry } from '../utils/srs.js';
import { VOCAB_BY_ID } from '../constants/vocabData.js';

afterEach(() => {
  try { localStorage.clear(); } catch { /* */ }
});

function hsk1Id() {
  return Object.keys(VOCAB_BY_ID).find((k) => VOCAB_BY_ID[k].hsk === 1);
}

describe('currentHskTarget', () => {
  it('starts at HSK 1 when nothing is beaten', () => {
    expect(currentHskTarget({})).toBe(1);
    expect(beatenHskLevels({})).toEqual([]);
  });
});

describe('cycleMeaningStatus (Characters-style soft cycle)', () => {
  it('Not yet → Seen → Not yet for soft-known meanings', () => {
    const id = hsk1Id();
    expect(cycleMeaningStatus(id)).toBe('seen');
    expect(isWordSeen(loadGame().srsMap[id])).toBe(true);
    expect(isSoftKnownMeaning(loadGame().srsMap[id])).toBe(true);

    expect(cycleMeaningStatus(id)).toBe('cleared');
    expect(loadGame().srsMap[id]).toBeUndefined();
  });

  it('does not wipe study-owned Learning / Mastered cards', () => {
    const id = hsk1Id();
    const entry = newMultiSrsEntry();
    entry.everCorrect = true;
    entry.introduced = true;
    entry.recall.repetitions = 2;
    entry.recall.lastSeen = Date.now();
    saveGame({ [id]: entry }, defaultStats(), null);

    expect(isSoftKnownMeaning(loadGame().srsMap[id])).toBe(false);
    expect(cycleMeaningStatus(id)).toBeNull();
    expect(loadGame().srsMap[id]?.everCorrect).toBe(true);
  });

  it('clearKnownMeaning refuses non-soft cards', () => {
    const id = hsk1Id();
    markKnownMeaning(id);
    const save = loadGame();
    const entry = { ...save.srsMap[id], everCorrect: true };
    // Keep full skill tracks so saveGame mastery math stays happy.
    saveGame({ ...save.srsMap, [id]: entry }, save.stats, save.hskLevels);
    expect(clearKnownMeaning(id)).toBe(false);
    expect(loadGame().srsMap[id]).toBeTruthy();
  });
});
