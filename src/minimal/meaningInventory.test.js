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
  setStudyHskFocus,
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

  it('honours an explicit higher starting focus without claiming lower-level mastery', () => {
    expect(currentHskTarget({}, 2)).toBe(2);
    expect(currentHskTarget({}, 3)).toBe(3);
    expect(beatenHskLevels({})).toEqual([]);
  });

  it('advances the active focus once 90% of that level is officially learned', () => {
    const ids = Object.keys(VOCAB_BY_ID).filter((id) => VOCAB_BY_ID[id].hsk === 1);
    const learned = Object.fromEntries(ids.slice(0, Math.ceil(ids.length * 0.9)).map((id) => {
      const entry = newMultiSrsEntry();
      entry.everCorrect = true;
      entry.recall.repetitions = 8;
      entry.reading.repetitions = 8;
      entry.listening.repetitions = 8;
      return [id, entry];
    }));
    expect(beatenHskLevels(learned)).toContain(1);
    expect(currentHskTarget(learned, 1)).toBe(2);
  });
});

describe('setStudyHskFocus', () => {
  it('moves the study band without rewriting existing cards', () => {
    const id = hsk1Id();
    const card = newMultiSrsEntry();
    card.everCorrect = true;
    card.recall.repetitions = 4;
    saveGame({ [id]: card }, defaultStats(), [1], { hskFocusLevel: 1 });

    const result = setStudyHskFocus(2);
    expect(result).toEqual({ hskFocusLevel: 2, hskLevels: [2] });

    const save = loadGame();
    expect(save.hskFocusLevel).toBe(2);
    expect(save.hskLevels).toEqual([2]);
    expect(save.srsMap[id].recall.repetitions).toBe(4);
    expect(save.srsMap[id].everCorrect).toBe(true);
    expect(currentHskTarget(save.srsMap, save.hskFocusLevel)).toBe(2);
  });

  it('rejects a junk level and leaves the save alone', () => {
    saveGame({}, defaultStats(), [1], { hskFocusLevel: 1 });
    expect(setStudyHskFocus(9)).toBeNull();
    expect(loadGame().hskFocusLevel).toBe(1);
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

  it('does not wipe study-owned Learning / Learned cards', () => {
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
