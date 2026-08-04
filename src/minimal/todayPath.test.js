import { describe, it, expect, beforeEach, vi } from 'vitest';
import { nextOpenPathStep, pathKeyForStudySession, pickMapEarStepMeta } from './todayPath.js';

describe('nextOpenPathStep', () => {
  const steps = [
    { key: 'smart-mix', title: 'Smart Mix' },
    { key: 'refresh', title: 'To refresh' },
    { key: 'tone-gym', title: 'Tone Gym' },
  ];

  it('returns first unfinished step', () => {
    expect(nextOpenPathStep(steps, new Set()).key).toBe('smart-mix');
    expect(nextOpenPathStep(steps, new Set(['smart-mix'])).key).toBe('refresh');
  });

  it('assumes completing key is done when looking ahead', () => {
    expect(nextOpenPathStep(steps, new Set(), ['smart-mix']).key).toBe('refresh');
    expect(nextOpenPathStep(steps, new Set(['smart-mix']), ['refresh']).key).toBe('tone-gym');
  });

  it('returns null when everything is done', () => {
    expect(nextOpenPathStep(steps, new Set(['smart-mix', 'refresh', 'tone-gym']))).toBeNull();
  });
});

describe('pathKeyForStudySession', () => {
  it('maps default mix to smart-mix', () => {
    expect(pathKeyForStudySession({})).toBe('smart-mix');
  });
  it('maps refresh and drills', () => {
    expect(pathKeyForStudySession({ refreshOnly: true })).toBe('refresh');
    expect(pathKeyForStudySession({ focusDrill: 'cloze' })).toBe('drill-cloze');
  });
  it('returns null for non-path sessions', () => {
    expect(pathKeyForStudySession({ weakOnly: true })).toBeNull();
    expect(pathKeyForStudySession({ wordId: 'x' })).toBeNull();
    expect(pathKeyForStudySession({ focusSkill: 'reading' })).toBeNull();
  });
});

describe('pickMapEarStepMeta', () => {
  it('prefers reinforce suggestion over gym', () => {
    const step = pickMapEarStepMeta({
      studiedEverCount: 50,
      charProg: { exposed: 0, tracked: 100 },
      gym: { mastered: false },
      suggestion: { key: 'c:d-t', wordId: null },
      earStillLearning: true,
      showToneHero: true,
    });
    expect(step.key).toBe('reinforce');
    expect(step.launch).toEqual({ kind: 'tones', opts: { focus: 'c:d-t' } });
  });
});
