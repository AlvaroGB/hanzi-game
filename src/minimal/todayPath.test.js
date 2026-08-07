import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  nextOpenPathStep,
  pathKeyForStudySession,
  pickMapEarStepMeta,
  pickCharacterPathStep,
  pickSoundPathStep,
  buildTodayPathSteps,
  resolveStudyPathContinue,
  PATH_CHARACTERS_TODAY,
  PATH_SOUNDS_TODAY,
} from './todayPath.js';
import { clearPathDone } from './pathProgress.js';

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
  it('maps pillar drills to stable daily keys', () => {
    expect(pathKeyForStudySession({ focusDrill: 'char-discover' })).toBe(PATH_CHARACTERS_TODAY);
    expect(pathKeyForStudySession({ focusDrill: 'listen-sentence' })).toBe(PATH_SOUNDS_TODAY);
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

describe('daily pillars', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('pickCharacterPathStep always returns characters-today', () => {
    const step = pickCharacterPathStep({
      charProg: { exposed: 10, tracked: 20 },
      itemsStudied: 50,
      studiedEverCount: 50,
      daySeed: 20260805,
    });
    expect(step.key).toBe(PATH_CHARACTERS_TODAY);
    expect(step.launch?.kind).toBeTruthy();
  });

  it('pickSoundPathStep always returns sounds-today', () => {
    const step = pickSoundPathStep({
      gym: { mastered: false },
      suggestion: null,
      itemsStudied: 50,
      studiedSet: new Set(),
      srsMap: {},
      hskLevels: [1, 2, 3],
      daySeed: 20260805,
      showToneHero: true,
    });
    expect(step.key).toBe(PATH_SOUNDS_TODAY);
    expect(step.launch?.kind).toMatch(/tones|study/);
  });

  it('buildTodayPathSteps always includes both pillars', () => {
    const steps = buildTodayPathSteps({
      snapshot: { srsMap: {}, itemsStudied: 20, studiedEverCount: 20, hsk: [1] },
      daySeed: 20260805,
    });
    const keys = steps.map((s) => s.key);
    expect(keys).toContain('smart-mix');
    expect(keys).toContain(PATH_CHARACTERS_TODAY);
    expect(keys).toContain(PATH_SOUNDS_TODAY);
    expect(keys.indexOf(PATH_CHARACTERS_TODAY)).toBeLessThan(keys.indexOf(PATH_SOUNDS_TODAY));
  });
});

describe('buildTodayPathSteps refresh row is sticky', () => {
  beforeEach(() => {
    const store = new Map();
    globalThis.localStorage = {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
      clear: () => store.clear(),
      get length() { return store.size; },
      key: (i) => [...store.keys()][i] ?? null,
    };
    clearPathDone();
  });

  it('keeps the "refresh" row on the path even after the live backlog clears', async () => {
    const { VOCAB_BY_ID } = await import('../constants/vocabData.js');
    const forgottenId = Object.keys(VOCAB_BY_ID).find((id) => VOCAB_BY_ID[id].hsk === 1);
    const forgottenSrsMap = { [forgottenId]: { everCorrect: true } };

    const withBacklog = buildTodayPathSteps({
      snapshot: { srsMap: forgottenSrsMap, itemsStudied: 20, studiedEverCount: 20, hsk: [1, 2, 3] },
      daySeed: 20260805,
    });
    expect(withBacklog.map((s) => s.key)).toContain('refresh');

    // Same calendar day, backlog now empty (the learner just cleared it) — the
    // row must still be there, not vanish from under the learner mid-day.
    const afterClearing = buildTodayPathSteps({
      snapshot: { srsMap: {}, itemsStudied: 20, studiedEverCount: 20, hsk: [1, 2, 3] },
      daySeed: 20260805,
    });
    expect(afterClearing.map((s) => s.key)).toContain('refresh');
  });
});

describe('resolveStudyPathContinue', () => {
  it('freezes the next daily phase — never a checklist drill — while a daily run is active', () => {
    const dailyRun = {
      index: 0,
      phases: [
        { kind: 'study', pathKey: 'smart-mix', label: 'Due meanings' },
        { kind: 'tones', pathKey: 'tone-gym', label: 'Tone Gym' },
      ],
    };
    const meta = resolveStudyPathContinue({
      pathEarned: true,
      dailyRun,
      snapshot: { srsMap: {}, itemsStudied: 80, studiedEverCount: 80, hsk: [1] },
      pathDone: new Set(),
    });
    expect(meta.cta).toBe('Continue · Tone Gym');
    expect(meta.action).toEqual({
      type: 'daily-next',
      phase: dailyRun.phases[1],
    });
    // Must not advertise a featured checklist drill (Look-alikes etc.).
    expect(meta.title).not.toMatch(/look/i);
  });

  it('offers no continue CTA for an unfinished daily sitting', () => {
    const meta = resolveStudyPathContinue({
      pathEarned: false,
      dailyRun: {
        index: 0,
        phases: [
          { kind: 'study', pathKey: 'smart-mix', label: 'Due meanings' },
          { kind: 'tones', pathKey: 'tone-gym', label: 'Tone Gym' },
        ],
      },
      snapshot: { srsMap: {}, itemsStudied: 80, hsk: [1] },
      pathDone: new Set(),
    });
    expect(meta).toBeNull();
  });

  it('freezes a checklist path-step launch when not in a daily run', () => {
    const meta = resolveStudyPathContinue({
      pathEarned: true,
      dailyRun: null,
      snapshot: { srsMap: {}, itemsStudied: 20, studiedEverCount: 20, hsk: [1] },
      pathDone: new Set(),
    });
    expect(meta.action.type).toBe('path-step');
    expect(meta.action.step.key).not.toBe('smart-mix');
    expect(meta.cta).toBe(`Continue · ${meta.title}`);
    expect(meta.action.step.title).toBe(meta.title);
  });
});
