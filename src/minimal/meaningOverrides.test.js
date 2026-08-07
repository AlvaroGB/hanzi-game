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
  normalizeMeaningOverrides,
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

function studyMasteredEntry() {
  const entry = newMultiSrsEntry();
  entry.everCorrect = true;
  entry.introduced = true;
  entry.recall.repetitions = 8;
  entry.recall.lastSeen = Date.now();
  entry.reading.repetitions = 8;
  entry.reading.lastSeen = Date.now();
  return entry;
}

describe('meaningOverrides cycle', () => {
  it('cycles Not yet → Seen → Learning → Learned → Not yet without mutating SRS', () => {
    const id = hsk1Id();
    expect(cycleMeaningOverride(id, undefined)).toBe('seen');
    expect(effectiveMeaningStatus(id, undefined)).toBe('seen');
    expect(loadGame()?.srsMap?.[id]).toBeUndefined();

    expect(cycleMeaningOverride(id, undefined)).toBe('learning');
    expect(cycleMeaningOverride(id, undefined)).toBe('learned');
    expect(cycleMeaningOverride(id, undefined)).toBe('unseen');
    expect(readMeaningOverrides().meanings[id]).toBeUndefined();
    expect(loadGame()?.srsMap?.[id]).toBeUndefined();
  });

  it('lands on Learned in one step from Learning (no double-advance)', () => {
    // Mobile long-press used to also fire contextmenu, skipping green.
    const id = hsk1Id();
    setMeaningOverride(id, 'learning');
    expect(cycleMeaningOverride(id, undefined)).toBe('learned');
    expect(effectiveMeaningStatus(id, undefined)).toBe('learned');
  });

  it('does not wipe a study-owned Learned card when cycling', () => {
    const id = hsk1Id();
    saveGame({ [id]: studyMasteredEntry() }, defaultStats(), null);

    const card = loadGame().srsMap[id];
    expect(derivedMeaningStatus(card)).toBe('learned');

    // Next after learned is unseen (override), SRS stays intact.
    expect(cycleMeaningOverride(id, card)).toBe('unseen');
    expect(loadGame().srsMap[id]?.everCorrect).toBe(true);
    expect(effectiveMeaningStatus(id, loadGame().srsMap[id], { useOverrides: true })).toBe('unseen');
    expect(effectiveMeaningStatus(id, loadGame().srsMap[id], { useOverrides: false })).toBe('learned');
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
  it('prefers higher rank then newer updatedAt; migrates legacy mastered', () => {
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
    expect(m.meanings.x.status).toBe('learned');
    expect(m.prefs.showOverrides).toBe(false);
  });
});

describe('legacy mastered → learned', () => {
  it('normalizeMeaningOverrides coerces mastered to learned', () => {
    const n = normalizeMeaningOverrides({
      version: 1,
      meanings: { a: { status: 'mastered', updatedAt: 1 } },
      prefs: { showOverrides: true },
    });
    expect(n.meanings.a.status).toBe('learned');
  });
});

describe('progress-layer overrides', () => {
  it('manual Learned feeds discovery but not Progress mastery', () => {
    const id = hsk1Id();
    expect(isProgressMastered(id, undefined)).toBe(false);
    setMeaningOverride(id, 'learned');
    expect(isProgressMastered(id, undefined)).toBe(false);
    expect(isProgressSeen(id, undefined)).toBe(true);
    expect(isProgressEverStudied(id, undefined)).toBe(true);
    expect(loadGame()?.srsMap?.[id]).toBeUndefined();

    expect(masteredWordCount({})).toBe(0);
    expect(masteredByHsk({})[1] || 0).toBe(0);
    expect(discoveredByHsk({})[1]).toBeGreaterThanOrEqual(1);

    const snap = loadSnapshot();
    expect(snap.masteredCount).toBe(0);
    expect(snap.masteredByHskLevel[1] || 0).toBe(0);
    expect(snap.discoveredByHskLevel[1]).toBeGreaterThanOrEqual(1);
  });

  it('demoting shelf colour does not drop study-earned Progress mastery', () => {
    const id = hsk1Id();
    saveGame({ [id]: studyMasteredEntry() }, defaultStats(), null);

    const before = masteredByHsk(loadGame().srsMap)[1];
    expect(before).toBeGreaterThanOrEqual(1);
    setMeaningOverride(id, 'unseen');
    expect(isProgressMastered(id, loadGame().srsMap[id])).toBe(true);
    expect(masteredByHsk(loadGame().srsMap)[1]).toBe(before);
    expect(effectiveMeaningStatus(id, loadGame().srsMap[id])).toBe('unseen');
  });

  it('clearAllMeaningOverrides removes discovery marks without inventing mastery', () => {
    const id = hsk1Id();
    setMeaningOverride(id, 'learned');
    expect(masteredWordCount({})).toBe(0);
    expect(discoveredByHsk({})[1]).toBeGreaterThanOrEqual(1);
    const { removed } = clearAllMeaningOverrides();
    expect(removed).toBe(1);
    expect(masteredWordCount({})).toBe(0);
    expect(discoveredByHsk({})[1] || 0).toBe(0);
    expect(readMeaningOverrides().meanings[id]).toBeUndefined();
  });
});
