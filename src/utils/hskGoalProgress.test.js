import { describe, expect, it } from 'vitest';
import { ALL_VOCAB } from '../constants/vocabData.js';
import {
  buildHskGoalForecast,
  computeHskGoalProgress,
  getLocalDateKey,
  getSimpleMasteryLabelKey,
  upsertHskGoalHistory,
} from './hskGoalProgress.js';

const makeStudiedCard = (repetitions) => ({
  repetitions,
  interval: repetitions,
  easeFactor: 2.5,
  nextReview: 0,
  lastSeen: 1,
});

const firstHskWord = (level) => ALL_VOCAB.find((vocab) => vocab.hsk === level)?.id;
const firstExtraWord = () => ALL_VOCAB.find((vocab) => vocab.hsk === 0)?.id;

describe('hskGoalProgress', () => {
  it('counts cumulative Stable+ progress and ignores HSK 0 extras', () => {
    const hsk1Id = firstHskWord(1);
    const hsk2Id = firstHskWord(2);
    const extraId = firstExtraWord();

    const progress = computeHskGoalProgress({
      [hsk1Id]: makeStudiedCard(6),
      [hsk2Id]: makeStudiedCard(6),
      [extraId]: makeStudiedCard(10),
    });

    const hsk1 = progress.find(({ level }) => level === 1);
    const hsk2 = progress.find(({ level }) => level === 2);
    const hsk3 = progress.find(({ level }) => level === 3);

    expect(hsk1.stable).toBe(1);
    expect(hsk2.stable).toBe(2);
    expect(hsk3.stable).toBe(2);
  });

  it('maps display mastery to simple learner labels', () => {
    expect(getSimpleMasteryLabelKey(0)).toBe('New');
    expect(getSimpleMasteryLabelKey(1)).toBe('Learning');
    expect(getSimpleMasteryLabelKey(2)).toBe('Learning');
    expect(getSimpleMasteryLabelKey(3)).toBe('Stable');
    expect(getSimpleMasteryLabelKey(4)).toBe('Strong');
    expect(getSimpleMasteryLabelKey(5)).toBe('Mastered');
  });

  it('upserts today into the HSK goal history without duplicating unchanged data', () => {
    const hsk1Id = firstHskWord(1);
    const today = getLocalDateKey();
    const srsMap = { [hsk1Id]: makeStudiedCard(6) };

    const firstWrite = upsertHskGoalHistory({}, srsMap, today);
    const secondWrite = upsertHskGoalHistory(firstWrite.history, srsMap, today);

    expect(firstWrite.changed).toBe(true);
    expect(secondWrite.changed).toBe(false);
    expect(firstWrite.history[today].stable[1]).toBe(1);
    expect(firstWrite.history[today].total[1]).toBeGreaterThan(0);
  });

  it('projects completion only when real recent history is rising', () => {
    const projected = buildHskGoalForecast({
      '2026-04-10': { stable: { 1: 5, 2: 5, 3: 5 }, total: { 1: 10, 2: 20, 3: 30 } },
      '2026-04-11': { stable: { 1: 6, 2: 6, 3: 6 }, total: { 1: 10, 2: 20, 3: 30 } },
      '2026-04-12': { stable: { 1: 8, 2: 8, 3: 8 }, total: { 1: 10, 2: 20, 3: 30 } },
    }, 1);

    const flat = buildHskGoalForecast({
      '2026-04-10': { stable: { 1: 5, 2: 5, 3: 5 }, total: { 1: 10, 2: 20, 3: 30 } },
      '2026-04-11': { stable: { 1: 5, 2: 5, 3: 5 }, total: { 1: 10, 2: 20, 3: 30 } },
      '2026-04-12': { stable: { 1: 5, 2: 5, 3: 5 }, total: { 1: 10, 2: 20, 3: 30 } },
    }, 1);

    expect(projected.status).toBe('projected');
    expect(projected.projection?.endDateKey).toBeTruthy();
    expect(flat.status).toBe('flat');
    expect(flat.projection).toBeNull();
  });
});
