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
import { loadGame, saveGame, readLocalSaveData, defaultStats } from '../utils/saveLoad.js';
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
  entry.listening.repetitions = 8;
  entry.listening.lastSeen = Date.now();
  return entry;
}

describe('meaningOverrides cycle', () => {
  it('cycles Not yet → Seen → Learning → Not yet without mutating SRS', () => {
    const id = hsk1Id();
    expect(cycleMeaningOverride(id, undefined)).toBe('seen');
    expect(effectiveMeaningStatus(id, undefined)).toBe('seen');
    expect(loadGame()?.srsMap?.[id]).toBeUndefined();

    expect(cycleMeaningOverride(id, undefined)).toBe('learning');
    expect(cycleMeaningOverride(id, undefined)).toBe('unseen');
    expect(readMeaningOverrides().meanings[id]).toBeUndefined();
    expect(loadGame()?.srsMap?.[id]).toBeUndefined();
  });

  it('never lets a manual cycle certify Learned', () => {
    const id = hsk1Id();
    setMeaningOverride(id, 'learning');
    expect(cycleMeaningOverride(id, undefined)).toBe('unseen');
    expect(effectiveMeaningStatus(id, undefined)).toBe('unseen');
  });

  it('does not let a manual override hide a study-owned Learned card', () => {
    const id = hsk1Id();
    saveGame({ [id]: studyMasteredEntry() }, defaultStats(), null);

    const card = loadGame().srsMap[id];
    expect(derivedMeaningStatus(card)).toBe('learned');

    expect(cycleMeaningOverride(id, card)).toBe('learned');
    expect(loadGame().srsMap[id]?.everCorrect).toBe(true);
    expect(effectiveMeaningStatus(id, loadGame().srsMap[id], { useOverrides: true })).toBe('learned');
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
  it('prefers higher rank then newer updatedAt; migrates legacy manual green to Learning', () => {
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
    expect(m.meanings.x.status).toBe('learning');
    expect(m.prefs.showOverrides).toBe(false);
  });
});

describe('legacy manual green migration', () => {
  it('normalizeMeaningOverrides coerces v1 mastered/learned to Learning', () => {
    const n = normalizeMeaningOverrides({
      version: 1,
      meanings: { a: { status: 'mastered', updatedAt: 1 } },
      prefs: { showOverrides: true },
    });
    expect(n.meanings.a.status).toBe('learning');
  });

  it('writes the migrated v2 Learning status on the next normal save', () => {
    const id = hsk1Id();
    localStorage.setItem('hanzi_meaning_overrides', JSON.stringify({
      version: 1,
      meanings: { [id]: { status: 'learned', updatedAt: 1 } },
      prefs: { showOverrides: true },
    }));
    // Empty SRS is treated as an orphan slate and must not re-embed leftover
    // museum marks. Migration still rides the next save of a real study map.
    saveGame({ [id]: studyMasteredEntry() }, defaultStats(), [1]);
    const saved = readLocalSaveData();
    expect(saved.meaningOverrides).toMatchObject({ version: 2, meanings: { [id]: { status: 'learning' } } });
  });
});

describe('progress-layer overrides', () => {
  it('manual Learning feeds discovery but not Progress mastery or practice history', () => {
    const id = hsk1Id();
    expect(isProgressMastered(id, undefined)).toBe(false);
    setMeaningOverride(id, 'learning');
    expect(isProgressMastered(id, undefined)).toBe(false);
    expect(isProgressSeen(id, undefined)).toBe(true);
    expect(isProgressEverStudied(id, undefined)).toBe(false);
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
    expect(effectiveMeaningStatus(id, loadGame().srsMap[id])).toBe('learned');
  });

  it('clearAllMeaningOverrides removes discovery marks without inventing mastery', () => {
    const id = hsk1Id();
    setMeaningOverride(id, 'learning');
    expect(masteredWordCount({})).toBe(0);
    expect(discoveredByHsk({})[1]).toBeGreaterThanOrEqual(1);
    const { removed } = clearAllMeaningOverrides();
    expect(removed).toBe(1);
    expect(masteredWordCount({})).toBe(0);
    expect(discoveredByHsk({})[1] || 0).toBe(0);
    expect(readMeaningOverrides().meanings[id]).toBeUndefined();
  });
});
