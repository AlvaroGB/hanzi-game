import { describe, it, expect, beforeEach } from 'vitest';
import { BELTS, beltFor, recordBeltWin, getBeltWins, clearBeltWins } from './belts.js';

beforeEach(() => clearBeltWins());

describe('beltFor', () => {
  it('starts everyone at white with no wins', () => {
    const { belt, wins } = beltFor(0);
    expect(belt.id).toBe('white');
    expect(wins).toBe(0);
  });

  it('lands exactly on each belt at its threshold', () => {
    for (const b of BELTS) {
      expect(beltFor(b.at).belt.id).toBe(b.id);
    }
  });

  it('stays on a belt until the next threshold is reached', () => {
    expect(beltFor(9).belt.id).toBe('white');
    expect(beltFor(10).belt.id).toBe('yellow');
    expect(beltFor(24).belt.id).toBe('yellow');
    expect(beltFor(25).belt.id).toBe('orange');
  });

  it('reports progress through the current band, not overall', () => {
    // yellow spans 10..25, so 17 wins is a bit under halfway.
    const { belt, progress, toNext, next } = beltFor(17);
    expect(belt.id).toBe('yellow');
    expect(next.id).toBe('orange');
    expect(toNext).toBe(8);
    expect(progress).toBeCloseTo(7 / 15, 5);
  });

  it('caps at black with no next belt and full progress', () => {
    const { belt, next, progress, toNext } = beltFor(10_000);
    expect(belt.id).toBe('black');
    expect(next).toBeNull();
    expect(progress).toBe(1);
    expect(toNext).toBe(0);
  });

  it('treats junk and negatives as zero rather than throwing', () => {
    expect(beltFor(-5).belt.id).toBe('white');
    expect(beltFor(undefined).belt.id).toBe('white');
    expect(beltFor(NaN).belt.id).toBe('white');
  });
});

describe('recordBeltWin', () => {
  it('counts wins per drill key independently', () => {
    recordBeltWin('recall');
    recordBeltWin('recall');
    recordBeltWin('reading');
    expect(getBeltWins()).toEqual({ recall: 2, reading: 1 });
  });

  it('flags the promotion on the win that crosses a threshold', () => {
    // 9 wins leaves us one short of yellow.
    for (let i = 0; i < 9; i += 1) recordBeltWin('recall');
    const ninth = beltFor(getBeltWins().recall);
    expect(ninth.belt.id).toBe('white');

    const tenth = recordBeltWin('recall');
    expect(tenth.promoted).toBe(true);
    expect(tenth.before.id).toBe('white');
    expect(tenth.after.id).toBe('yellow');

    // The very next win is inside the band, so it must NOT read as a promotion.
    expect(recordBeltWin('recall').promoted).toBe(false);
  });

  it('ignores a missing key instead of writing an undefined bucket', () => {
    expect(recordBeltWin(null)).toBeNull();
    expect(getBeltWins()).toEqual({});
  });
});
