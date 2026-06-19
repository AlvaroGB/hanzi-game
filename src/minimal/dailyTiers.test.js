import { describe, it, expect } from 'vitest';
import { getDailyTier, DAILY_TIERS, GOAL_TIER, tierThreshold } from './dailyTiers.js';

describe('getDailyTier', () => {
  it('is "not started" with zero words', () => {
    const t = getDailyTier(0, 20);
    expect(t.current).toBeNull();
    expect(t.index).toBe(-1);
    expect(t.next.id).toBe('snake');
    expect(t.goalMet).toBe(false);
    expect(t.atApex).toBe(false);
  });

  it('becomes a 蛇 snake on the very first word (goal not yet met)', () => {
    const t = getDailyTier(1, 20);
    expect(t.current.id).toBe('snake');
    expect(t.next.id).toBe('alligator');
    expect(t.goalMet).toBe(false);
  });

  it('reaches the alligator exactly at the goal (goal × 1)', () => {
    const below = getDailyTier(19, 20);
    expect(below.current.id).toBe('snake');
    expect(below.goalMet).toBe(false);

    const at = getDailyTier(20, 20);
    expect(at.current.id).toBe('alligator');
    expect(at.goalMet).toBe(true);
    expect(at.toNext).toBe(20); // 40 (熊猫) - 20
  });

  it('the goal tier is the alligator (鳄鱼)', () => {
    expect(GOAL_TIER.id).toBe('alligator');
    expect(GOAL_TIER.mult).toBe(1);
  });

  it('ascends the ranks above the goal', () => {
    expect(getDailyTier(40, 20).current.id).toBe('panda');    // 2×
    expect(getDailyTier(70, 20).current.id).toBe('monk');     // 3.5×
    expect(getDailyTier(120, 20).current.id).toBe('dragon');  // 6×
  });

  it('caps at the 龙 dragon apex with a full ring and no next rank', () => {
    const t = getDailyTier(999, 20);
    expect(t.current.id).toBe('dragon');
    expect(t.atApex).toBe(true);
    expect(t.next).toBeNull();
    expect(t.ringValue).toBe(1);
    expect(t.toNext).toBe(0);
  });

  it('ring fills proportionally between two ranks', () => {
    // goal 20: 鳄鱼 at 20, 熊猫 at 40 → 30 is halfway
    expect(getDailyTier(30, 20).ringValue).toBeCloseTo(0.5, 5);
  });

  it('scales thresholds with the chosen goal', () => {
    // goal 10: 鳄鱼 at 10, 熊猫 at 20, 龙 at 60
    expect(getDailyTier(10, 10).current.id).toBe('alligator');
    expect(getDailyTier(60, 10).current.id).toBe('dragon');
    // 蛇 always unlocks at the first word regardless of goal
    expect(tierThreshold(DAILY_TIERS[0], 100)).toBe(1);
  });

  it('falls back to a sane goal when given 0', () => {
    const t = getDailyTier(20, 0); // treated as default 20
    expect(t.current.id).toBe('alligator');
  });
});
