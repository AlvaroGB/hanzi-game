/* @vitest-environment jsdom */
import { describe, expect, it, afterEach } from 'vitest';
import {
  cycleMeaningOverride,
  derivedMeaningStatus,
  effectiveMeaningStatus,
  meaningShelfFilterKey,
  setShowMeaningOverrides,
  getShowMeaningOverrides,
  readMeaningOverrides,
  mergeMeaningOverrides,
  clearMeaningOverridesLocal,
  clearAllMeaningOverrides,
  isProgressMastered,
  isProgressSeen,
  isProgressEverStudied,
  setMeaningOverride,
} from './meaningOverrides.js';
import { loadGame, saveGame, defaultStats } from '../utils/saveLoad.js';
import { newMultiSrsEntry } from '../utils/srs.js';
import { VOCAB_BY_ID } from '../constants/vocabData.js';
import { masteredByHsk, discoveredByHsk, loadSnapshot, masteredWordCount } from './data.js';

afterEach(() => {
  try { localStorage.clear(); } catch { /* */ }
  clearMeaningOverridesLocal();
});

function hsk1Id() {
  return Object.keys(VOCAB_BY_ID).find((k) => VOCAB_BY_ID[k].hsk === 1);
}

describe('meaningOverrides cycle', () => {
  it('cycles Not yet → Seen → Learning → Mastered → Not yet without mutating SRS', () => {
    const id = hsk1Id();
    expect(cycleMeaningOverride(id, undefined)).toBe('seen');
    expect(effectiveMeaningStatus(id, undefined)).toBe('seen');
    expect(loadGame()?.srsMap?.[id]).toBeUndefined();

    expect(cycleMeaningOverride(id, undefined)).toBe('learning');
    expect(cycleMeaningOverride(id, undefined)).toBe('mastered');
    expect(cycleMeaningOverride(id, undefined)).toBe('unseen');
    expect(readMeaningOverrides().meanings[id]).toBeUndefined();
    expect(loadGame()?.srsMap?.[id]).toBeUndefined();
  });

  it('does not wipe a study-owned Mastered card when cycling', () => {
    const id = hsk1Id();
    const entry = newMultiSrsEntry();
    entry.everCorrect = true;
    entry.introduced = true;
    entry.recall.repetitions = 8;
    entry.recall.lastSeen = Date.now();
    entry.reading.repetitions = 8;
    entry.reading.lastSeen = Date.now();
    saveGame({ [id]: entry }, defaultStats(), null);

    const card = loadGame().srsMap[id];
    expect(derivedMeaningStatus(card)).toBe('mastered');

    // Next after mastered is unseen (override), SRS stays intact.
    expect(cycleMeaningOverride(id, card)).toBe('unseen');
    expect(loadGame().srsMap[id]?.everCorrect).toBe(true);
    expect(effectiveMeaningStatus(id, loadGame().srsMap[id], { useOverrides: true })).toBe('unseen');
    expect(effectiveMeaningStatus(id, loadGame().srsMap[id], { useOverrides: false })).toBe('mastered');
  });

  it('showOverrides toggle switches shelf view without clearing marks', () => {
    const id = hsk1Id();
    cycleMeaningOverride(id, undefined); // seen
    cycleMeaningOverride(id, undefined); // learning
    expect(getShowMeaningOverrides()).toBe(true);
    expect(meaningShelfFilterKey(id, undefined)).toBe('learning');

    setShowMeaningOverrides(false);
    expect(getShowMeaningOverrides()).toBe(false);
    expect(meaningShelfFilterKey(id, undefined, { useOverrides: false })).toBe('undiscovered');
    expect(Object.keys(readMeaningOverrides().meanings)).toContain(id);
  });
});

describe('mergeMeaningOverrides', () => {
  it('prefers higher rank then newer updatedAt', () => {
    const a = {
      version: 1,
      meanings: { x: { status: 'seen', updatedAt: 10 } },
      prefs: { showOverrides: true },
    };
    const b = {
      version: 1,
      meanings: { x: { status: 'mastered', updatedAt: 1 } },
      prefs: { showOverrides: false },
    };
    const m = mergeMeaningOverrides(a, b);
    expect(m.meanings.x.status).toBe('mastered');
    expect(m.prefs.showOverrides).toBe(false);
  });
});

describe('progress-layer overrides', () => {
  it('manual Mastered counts toward mastered/HSK/snapshot without SRS', () => {
    const id = hsk1Id();
    expect(isProgressMastered(id, undefined)).toBe(false);
    setMeaningOverride(id, 'mastered');
    expect(isProgressMastered(id, undefined)).toBe(true);
    expect(isProgressSeen(id, undefined)).toBe(true);
    expect(isProgressEverStudied(id, undefined)).toBe(true);
    expect(loadGame()?.srsMap?.[id]).toBeUndefined();

    expect(masteredWordCount({})).toBe(1);
    expect(masteredByHsk({})[1]).toBeGreaterThanOrEqual(1);
    expect(discoveredByHsk({})[1]).toBeGreaterThanOrEqual(1);

    const snap = loadSnapshot();
    expect(snap.masteredCount).toBeGreaterThanOrEqual(1);
    expect(snap.masteredByHskLevel[1]).toBeGreaterThanOrEqual(1);
    expect(snap.discoveredByHskLevel[1]).toBeGreaterThanOrEqual(1);
  });

  it('demoting a study-mastered word via override drops progress mastery', () => {
    const id = hsk1Id();
    const entry = newMultiSrsEntry();
    entry.everCorrect = true;
    entry.introduced = true;
    entry.recall.repetitions = 8;
    entry.recall.lastSeen = Date.now();
    entry.reading.repetitions = 8;
    entry.reading.lastSeen = Date.now();
    saveGame({ [id]: entry }, defaultStats(), null);

    const before = masteredByHsk(loadGame().srsMap)[1];
    setMeaningOverride(id, 'unseen');
    expect(isProgressMastered(id, loadGame().srsMap[id])).toBe(false);
    expect(masteredByHsk(loadGame().srsMap)[1]).toBe(before - 1);
  });

  it('clearAllMeaningOverrides restores study-derived progress', () => {
    const id = hsk1Id();
    setMeaningOverride(id, 'mastered');
    expect(masteredWordCount({})).toBe(1);
    const { removed } = clearAllMeaningOverrides();
    expect(removed).toBe(1);
    expect(masteredWordCount({})).toBe(0);
    expect(readMeaningOverrides().meanings[id]).toBeUndefined();
  });
});
