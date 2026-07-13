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

  it('stays empty until the 蛇 snake threshold (0.6× the goal = 12)', () => {
    const below = getDailyTier(11, 20);
    expect(below.current).toBeNull();
    expect(below.next.id).toBe('snake');

    const at = getDailyTier(12, 20);
    expect(at.current.id).toBe('snake');
    expect(at.next.id).toBe('alligator');
    expect(at.goalMet).toBe(false);
  });

  it('reaches the alligator exactly at the goal (goal × 1)', () => {
    const below = getDailyTier(19, 20);
    expect(below.current.id).toBe('snake');
    expect(below.goalMet).toBe(false);

    const at = getDailyTier(20, 20);
    expect(at.current.id).toBe('alligator');
    expect(at.goalMet).toBe(true);
    expect(at.toNext).toBe(30); // 50 (熊猫) - 20
  });

  it('the goal tier is the alligator (鳄鱼)', () => {
    expect(GOAL_TIER.id).toBe('alligator');
    expect(GOAL_TIER.mult).toBe(1);
  });

  it('ascends the ranks above the goal, each gap wider than the last', () => {
    expect(getDailyTier(50, 20).current.id).toBe('panda');    // 2.5×
    expect(getDailyTier(90, 20).current.id).toBe('monk');     // 4.5×
    expect(getDailyTier(140, 20).current.id).toBe('dragon');  // 7×
    // Gaps to the next rank grow: snake→gator 8, →panda 30, →monk 40, →dragon 50.
    expect(getDailyTier(12, 20).toNext).toBe(8);
    expect(getDailyTier(20, 20).toNext).toBe(30);
    expect(getDailyTier(50, 20).toNext).toBe(40);
    expect(getDailyTier(90, 20).toNext).toBe(50);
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
    // goal 20: 鳄鱼 at 20, 熊猫 at 50 → 35 is halfway
    expect(getDailyTier(35, 20).ringValue).toBeCloseTo(0.5, 5);
  });

  it('scales thresholds with the chosen goal', () => {
    // goal 10: 蛇 at 6, 鳄鱼 at 10, 熊猫 at 25, 龙 at 70
    expect(getDailyTier(6, 10).current.id).toBe('snake');
    expect(getDailyTier(10, 10).current.id).toBe('alligator');
    expect(getDailyTier(70, 10).current.id).toBe('dragon');
    // 蛇 scales with the goal too — 0.6× of 100 = 60
    expect(tierThreshold(DAILY_TIERS[0], 100)).toBe(60);
  });

  it('falls back to a sane goal when given 0', () => {
    const t = getDailyTier(20, 0); // treated as default 20
    expect(t.current.id).toBe('alligator');
  });
});
