import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { getDailyTier, DAILY_TIERS, GOAL_TIER, tierThreshold, ladderThresholds, safeDailyGoal } from './dailyTiers.js';

describe('getDailyTier', () => {
  it('is "not started" with zero words', () => {
    const t = getDailyTier(0, 20);
    expect(t.current).toBeNull();
    expect(t.index).toBe(-1);
    expect(t.next.id).toBe('snake');
    expect(t.goalMet).toBe(false);
    expect(t.atApex).toBe(false);
  });

  it('stays empty until the 蛇 snake threshold (0.5× the goal = 10)', () => {
    const below = getDailyTier(9, 20);
    expect(below.current).toBeNull();
    expect(below.next.id).toBe('snake');

    const at = getDailyTier(10, 20);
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
    expect(at.toNext).toBe(15); // 35 (熊猫) - 20
  });

  it('the goal tier is the alligator (鳄鱼)', () => {
    expect(GOAL_TIER.id).toBe('alligator');
    expect(GOAL_TIER.mult).toBe(1);
  });

  it('each tier color is a --mn-rank-* token', () => {
    for (const t of DAILY_TIERS) {
      expect(t.color).toMatch(/^var\(--mn-rank-/);
    }
  });

  it('keeps the rank palette ordered warm to blue to green', () => {
    const css = readFileSync(new URL('./tokens.css', import.meta.url), 'utf8');
    const root = css.slice(css.indexOf('.mn-root {'), css.indexOf('@media (prefers-color-scheme: dark)'));
    expect(root).toContain('--mn-rank-snake:     var(--mn-warn);');
    expect(root).toContain('--mn-rank-alligator: var(--mn-learning);');
    expect(root).toContain('--mn-rank-dragon:    var(--mn-success);');
  });

  it('ascends post-goal ranks at realistic strong-day thresholds', () => {
    // goal 20: panda 35, monk 55, dragon 80
    expect(getDailyTier(35, 20).current.id).toBe('panda');
    expect(getDailyTier(55, 20).current.id).toBe('monk');
    expect(getDailyTier(80, 20).current.id).toBe('dragon');
    expect(getDailyTier(10, 20).toNext).toBe(10); // snake → alligator
    expect(getDailyTier(20, 20).toNext).toBe(15); // alligator → panda
    expect(getDailyTier(35, 20).toNext).toBe(20); // panda → monk
    expect(getDailyTier(55, 20).toNext).toBe(25); // monk → dragon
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
    // goal 20: 鳄鱼 at 20, 熊猫 at 35 → 27–28 is ~halfway (15 span)
    expect(getDailyTier(20 + 7.5, 20).ringValue).toBeCloseTo(0.5, 5);
  });

  it('scales thresholds with the chosen goal', () => {
    // goal 10: 蛇 at 5, 鳄鱼 at 10, 熊猫 at 18, 龙 at 40
    expect(getDailyTier(5, 10).current.id).toBe('snake');
    expect(getDailyTier(10, 10).current.id).toBe('alligator');
    expect(getDailyTier(40, 10).current.id).toBe('dragon');
    expect(tierThreshold(DAILY_TIERS[0], 100)).toBe(50); // 0.5×100
  });

  it('falls back to a sane goal when given 0', () => {
    const t = getDailyTier(20, 0); // treated as default 20
    expect(t.current.id).toBe('alligator');
  });

  it('floors tiny goals so 2 cards cannot reach dragon', () => {
    expect(safeDailyGoal(1)).toBe(5);
    expect(safeDailyGoal(0.5)).toBe(5);
    // With floor 5: snake 3, alligator 5, … dragon ≥ 20
    expect(getDailyTier(2, 1).current).toBeNull();
    expect(getDailyTier(2, 1).next?.id).toBe('snake');
    expect(getDailyTier(2, 0.5).current).toBeNull();
  });

  it('keeps ladder thresholds strictly increasing for small goals', () => {
    const th = ladderThresholds(5);
    for (let i = 1; i < th.length; i += 1) {
      expect(th[i]).toBeGreaterThan(th[i - 1]);
    }
    // 2 cards at min goal: still below snake (3)
    expect(getDailyTier(2, 5).current).toBeNull();
  });
});
