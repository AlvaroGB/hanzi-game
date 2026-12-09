import { describe, expect, it } from 'vitest';
import { DAILY_TIERS } from './dailyTiers.js';
import { canRenderStudyMode } from './Study.jsx';
import { drillsForSkill, getDrill } from './drills.js';

describe('phase 3 drill gates', () => {
  it('does not offer radical exercises', () => {
    expect(getDrill('radical-recall')?.status).toBe('hidden');
    expect(getDrill('spot-radical')?.status).toBe('hidden');
    const writing = drillsForSkill('writing').map((drill) => drill.id);
    expect(writing).not.toContain('radical-recall');
    expect(writing).not.toContain('spot-radical');
    expect(canRenderStudyMode({ id: '你', hanzi: '你' }, 'radical-quiz', new Set())).toBe(false);
    expect(canRenderStudyMode({ id: '你', hanzi: '你' }, 'radical-spot', new Set())).toBe(false);
  });

  it('orders rank colours orange, green, then blue', () => {
    expect(DAILY_TIERS.map((tier) => tier.color)).toEqual([
      'var(--mn-rank-snake)',
      'var(--mn-rank-dragon)',
      'var(--mn-rank-monk)',
      'var(--mn-rank-panda)',
      'var(--mn-rank-alligator)',
    ]);
  });
});
