import { describe, it, expect, beforeEach, vi } from 'vitest';
import { planDailySession, advanceRun, phaseLabel, currentPhase } from './dailySession.js';

vi.mock('./phoneticsLedger.js', () => ({
  takeSuggestions: vi.fn(() => []),
  masterySummary: vi.fn(() => ({ mastered: true, passed: 10, total: 10 })),
}));

vi.mock('./data.js', () => ({
  dueCount: vi.fn(() => 5),
  getSessionLength: vi.fn(() => 12),
}));

import { takeSuggestions, masterySummary } from './phoneticsLedger.js';

beforeEach(() => {
  takeSuggestions.mockReturnValue([]);
  masterySummary.mockReturnValue({ mastered: true, passed: 10, total: 10 });
});

describe('planDailySession', () => {
  it('always includes a meanings (study) phase first', () => {
    const plan = planDailySession({ due: 3, sessionLen: 12 });
    expect(plan.phases[0].kind).toBe('study');
    expect(plan.phases[0].pathKey).toBe('smart-mix');
  });

  it('adds reinforce ear when a suggestion exists', () => {
    takeSuggestions.mockReturnValue([{ key: 'c:d-t', wordId: 'x', at: 1 }]);
    masterySummary.mockReturnValue({ mastered: false });
    const plan = planDailySession({ due: 0 });
    expect(plan.phases.length).toBe(2);
    expect(plan.phases[1]).toMatchObject({
      kind: 'tones',
      pathKey: 'reinforce',
      opts: { focus: 'c:d-t' },
    });
  });

  it('adds free Tone Gym when ear unfinished and no suggestion', () => {
    masterySummary.mockReturnValue({ mastered: false });
    const plan = planDailySession({ due: 2 });
    expect(plan.phases.some((p) => p.pathKey === 'tone-gym')).toBe(true);
  });

  it('skips ear when gym mastered and no suggestion', () => {
    const plan = planDailySession({ due: 1 });
    expect(plan.phases.every((p) => p.kind === 'study')).toBe(true);
  });
});

describe('advanceRun / phaseLabel', () => {
  it('advances until exhausted', () => {
    const run = { id: 't', index: 0, phases: [{ kind: 'study' }, { kind: 'tones' }] };
    const mid = advanceRun(run);
    expect(mid.index).toBe(1);
    expect(advanceRun(mid)).toBeNull();
  });

  it('labels multi-phase progress', () => {
    const run = {
      index: 0,
      phases: [
        { kind: 'study', label: 'Due meanings' },
        { kind: 'tones', label: 'Train ear' },
      ],
    };
    expect(phaseLabel(run)).toBe('Due meanings · 1/2');
    expect(phaseLabel({ ...run, index: 1 })).toBe('Train ear · 2/2');
    expect(currentPhase(run).kind).toBe('study');
  });
});
