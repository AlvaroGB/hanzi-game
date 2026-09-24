import { describe, it, expect, beforeEach } from 'vitest';
import {
  DRILL_LEVEL_AT,
  DRILL_LEVEL_CAP,
  levelFor,
  recordBeltWin,
  getBeltWins,
  clearBeltWins,
} from './belts.js';

beforeEach(() => clearBeltWins());

describe('levelFor', () => {
  it('starts an untouched drill at level 1', () => {
    const { level, wins, next } = levelFor(0);
    expect(level).toBe(1);
    expect(wins).toBe(0);
    expect(next).toBe(2);
  });

  it('reaches level 2 at 4 correct answers and not before', () => {
    expect(DRILL_LEVEL_AT[2]).toBe(4);
    expect(levelFor(3).level).toBe(1);
    expect(levelFor(4).level).toBe(2);
  });

  it('lands exactly on each published threshold', () => {
    expect(DRILL_LEVEL_AT).toHaveLength(DRILL_LEVEL_CAP + 1);
    for (let level = 1; level <= DRILL_LEVEL_CAP; level += 1) {
      expect(levelFor(DRILL_LEVEL_AT[level]).level).toBe(level);
      if (level > 1) expect(levelFor(DRILL_LEVEL_AT[level] - 1).level).toBe(level - 1);
    }
  });

  it('widens the gaps and keeps every step strictly above the last', () => {
    expect(DRILL_LEVEL_AT[10]).toBe(36);
    expect(DRILL_LEVEL_AT[20]).toBe(95);
    expect(DRILL_LEVEL_AT[99]).toBe(2640);
    for (let level = 2; level <= DRILL_LEVEL_CAP; level += 1) {
      expect(DRILL_LEVEL_AT[level]).toBeGreaterThan(DRILL_LEVEL_AT[level - 1]);
    }
  });

  it('reports progress through the current level, not overall', () => {
    // Level 2 spans 4..8, so 6 correct answers is halfway to level 3.
    const { level, progress, toNext, next } = levelFor(6);
    expect(level).toBe(2);
    expect(next).toBe(3);
    expect(toNext).toBe(2);
    expect(progress).toBeCloseTo(0.5, 5);
  });

  it('puts the old black-belt count in the low 40s, under the cap', () => {
    const { level } = levelFor(400);
    expect(level).toBe(43);
    expect(level).toBeLessThan(DRILL_LEVEL_CAP);
  });

  it('caps at 99 with no next level and full progress', () => {
    const { level, next, progress, toNext } = levelFor(10_000);
    expect(level).toBe(99);
    expect(next).toBeNull();
    expect(progress).toBe(1);
    expect(toNext).toBe(0);
    expect(levelFor(DRILL_LEVEL_AT[99]).level).toBe(99);
  });

  it('treats junk and negatives as zero rather than throwing', () => {
    expect(levelFor(-5).level).toBe(1);
    expect(levelFor(undefined).level).toBe(1);
    expect(levelFor(NaN).level).toBe(1);
  });
});

describe('recordBeltWin', () => {
  it('counts wins per drill key independently', () => {
    recordBeltWin('recall');
    recordBeltWin('recall');
    recordBeltWin('reading');
    expect(getBeltWins()).toEqual({ recall: 2, reading: 1 });
  });

  it('flags the promotion on the win that crosses a level', () => {
    for (let i = 0; i < 3; i += 1) recordBeltWin('recall');
    expect(levelFor(getBeltWins().recall).level).toBe(1);

    const fourth = recordBeltWin('recall');
    expect(fourth.promoted).toBe(true);
    expect(fourth.before.level).toBe(1);
    expect(fourth.after.level).toBe(2);

    expect(recordBeltWin('recall').promoted).toBe(false);
  });

  it('ignores a missing key instead of writing an undefined bucket', () => {
    expect(recordBeltWin(null)).toBeNull();
    expect(getBeltWins()).toEqual({});
  });
});
