import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  nextOpenPathStep,
  firstOpenTodayPathStep,
  pathKeyForStudySession,
  pickMapEarStepMeta,
  pickCharacterPathStep,
  pickSoundPathStep,
  buildTodayPathSteps,
  getTodayPathSteps,
  resolveStudyPathContinue,
  PATH_CHARACTERS_TODAY,
  PATH_SOUNDS_TODAY,
  PATH_TALES_TODAY,
  pickTalePathStep,
  taleFitsLearnerLevel,
  talePathCopy,
  PATH_VOCAB_MORE,
} from './todayPath.js';
import { clearPathDone } from './pathProgress.js';

describe('nextOpenPathStep', () => {
  const steps = [
    { key: 'smart-mix', title: 'Smart Mix' },
    { key: 'refresh', title: 'To refresh' },
    { key: 'tone-gym', title: 'Tone gym' },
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

  it('pickCharacterPathStep offers Next characters, never Handwriting', () => {
    // High itemsStudied unlocks char-discover. Handwriting stays off the path
    // (needs pen & paper — grid-only).
    const step = pickCharacterPathStep({
      charProg: { exposed: 10, tracked: 20, learning: 5 },
      itemsStudied: 200,
      studiedEverCount: 50,
      daySeed: 20260805,
    });
    if (step) {
      expect(step.key).toBe(PATH_CHARACTERS_TODAY);
      expect(step.launch?.kind).toBe('study');
      expect(step.launch?.opts?.focusDrill).toBe('char-discover');
      expect(step.title).toMatch(/Next characters|character/i);
      expect(step.title).not.toMatch(/handwriting|notebook/i);
      expect(step.launch?.kind).not.toBe('notebook');
      expect(step.title).not.toMatch(/mark known|exposed/i);
      expect(step.launch?.opts?.focus).not.toBe('place');
      expect(step.launch?.opts?.focus).not.toBe('exposed');
    }
  });

  it('never schedules Handwriting on the character pillar', () => {
    for (let seed = 0; seed < 40; seed += 1) {
      const step = pickCharacterPathStep({
        charProg: { exposed: 10, tracked: 30, learning: 12 },
        itemsStudied: 500,
        studiedEverCount: 100,
        daySeed: 20260800 + seed,
      });
      if (!step) continue;
      expect(step.launch?.kind).not.toBe('notebook');
      expect(step.title).not.toMatch(/handwriting|pen and paper/i);
    }
  });

  it('never schedules map self-assessment (mark known / train exposed)', () => {
    for (let seed = 0; seed < 40; seed += 1) {
      const step = pickCharacterPathStep({
        charProg: { exposed: 80, tracked: 5, learning: 0 },
        itemsStudied: 2,
        studiedEverCount: 2,
        daySeed: 20260800 + seed,
      });
      // Early learners often have nothing unlocked → no character pillar.
      if (!step) continue;
      expect(step.title).not.toMatch(/mark known|exposed/i);
      expect(step.launch?.opts?.focus).not.toBe('place');
      expect(step.launch?.opts?.focus).not.toBe('exposed');
    }
  });

  it('omits the character pillar when there is no real hand work', () => {
    const step = pickCharacterPathStep({
      charProg: { exposed: 0, tracked: 0, learning: 0 },
      itemsStudied: 0,
      studiedEverCount: 0,
      daySeed: 1,
    });
    expect(step).toBeNull();
  });

  it('does not pin Sounds today to a trivial f vs b suggestion', () => {
    const step = pickSoundPathStep({
      gym: { mastered: true },
      suggestion: { key: 'c:f-b' },
      itemsStudied: 40,
      studiedSet: new Set(),
      srsMap: {},
      hskLevels: [1, 2, 3],
      daySeed: 20260920,
      showToneHero: false,
    });
    expect(step.key).toBe(PATH_SOUNDS_TODAY);
    expect(step.title).not.toMatch(/f vs b/i);
    expect(step.launch?.opts?.focus).not.toBe('c:f-b');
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

  it('labels the first path row Study for a brand-new learner', () => {
    const steps = buildTodayPathSteps({
      snapshot: { srsMap: {}, itemsStudied: 0, studiedEverCount: 0, hsk: [1] },
      daySeed: 20260805,
    });
    expect(steps[0].key).toBe('smart-mix');
    expect(steps[0].title).toBe('Study');
  });

  it('gives a brand-new learner five doable steps and no sentence homework', () => {
    const steps = buildTodayPathSteps({
      snapshot: { srsMap: {}, itemsStudied: 0, studiedEverCount: 0, hsk: [1] },
      daySeed: 20260805,
    });
    expect(steps).toHaveLength(5);
    const titles = steps.map((s) => s.title);
    const keys = steps.map((s) => s.key);
    expect(titles).toContain('Study');
    expect(titles).toContain('Tone gym');
    expect(titles).toContain('Word listening');
    // Produce / character homework is not fair at 0 words — those wait for focusAt.
    expect(titles).not.toContain('Next characters');
    expect(titles).not.toContain('Say it out loud');
    expect(keys).not.toContain(PATH_CHARACTERS_TODAY);
    expect(keys).not.toContain('drill-say-it');
    expect(keys).not.toContain('drill-sentence-bloom');
    expect(keys).not.toContain('drill-read-context');
    expect(titles).not.toContain('Read in context');
    expect(titles).not.toContain('Sentence Bloom');
    expect(steps.find((s) => s.key === 'drill-listening').launch.opts.wordId).toBeUndefined();
    expect(keys).not.toContain(PATH_TALES_TODAY);
    // Pad fill is only focus-unlocked single-word work (recall / tone-match).
    for (const step of steps) {
      if (step.launch?.kind === 'study' && step.launch.opts?.focusDrill) {
        expect(['listening', 'recall', 'tone-match', 'writing']).toContain(step.launch.opts.focusDrill);
      }
    }
  });

  it('surfaces say-it once week-1 focusAt is met', () => {
    const steps = buildTodayPathSteps({
      snapshot: { srsMap: {}, itemsStudied: 7, studiedEverCount: 7, hsk: [1] },
      daySeed: 20260805,
    });
    const titles = steps.map((s) => s.title);
    expect(titles).toContain('Say it out loud');
    expect(titles).not.toContain('Next characters');
  });

  it('does not pad a mature path with Bloom or Read in context when they are not ready', () => {
    const steps = buildTodayPathSteps({
      snapshot: { srsMap: {}, itemsStudied: 40, studiedEverCount: 40, hsk: [1] },
      daySeed: 20260805,
    });
    const keys = steps.map((s) => s.key);
    const titles = steps.map((s) => s.title);
    expect(keys).not.toContain('drill-sentence-bloom');
    expect(titles).not.toContain('Sentence Bloom');
  });

  it('pads a mature path to at least five rows even with an empty SRS map', () => {
    const steps = buildTodayPathSteps({
      snapshot: { srsMap: {}, itemsStudied: 40, studiedEverCount: 40, hsk: [1] },
      daySeed: 20260805,
    });
    expect(steps.length).toBeGreaterThanOrEqual(5);
  });

  it('gives a mature path two vocab sittings and at most one daily extra pillar', () => {
    const steps = buildTodayPathSteps({
      snapshot: { srsMap: {}, itemsStudied: 20, studiedEverCount: 20, hsk: [1] },
      daySeed: 20260805,
    });
    const keys = steps.map((s) => s.key);
    expect(keys).toContain('smart-mix');
    expect(keys).toContain(PATH_VOCAB_MORE);
    expect(steps.find((s) => s.key === PATH_VOCAB_MORE)?.launch?.opts?.wordPractice).toBe(true);
    const extras = [PATH_SOUNDS_TODAY, PATH_CHARACTERS_TODAY, PATH_TALES_TODAY, 'grammar-due'];
    const extraHits = extras.filter((k) => keys.includes(k));
    expect(extraHits.length).toBeLessThanOrEqual(1);
    const vocabKeys = keys.filter((k) => k === 'smart-mix' || k === PATH_VOCAB_MORE || k === 'refresh' || k.startsWith('drill-'));
    expect(vocabKeys.length).toBeGreaterThanOrEqual(extraHits.length);
    expect(keys).not.toContain('drill-grammar');
    expect(keys).not.toContain('drill-grammar-apply');
    expect(steps.map((s) => s.title)).not.toContain('Grammar points');
  });
});

describe('taleFitsLearnerLevel', () => {
  it('keeps the focus band and one below, never above', () => {
    expect(taleFitsLearnerLevel({ hsk: 1 }, 1)).toBe(true);
    expect(taleFitsLearnerLevel({ hsk: 2 }, 1)).toBe(false);
    expect(taleFitsLearnerLevel({ hsk: 1 }, 2)).toBe(true);
    expect(taleFitsLearnerLevel({ hsk: 2 }, 2)).toBe(true);
    expect(taleFitsLearnerLevel({ hsk: 1 }, 3)).toBe(false);
    expect(taleFitsLearnerLevel({ hsk: 2 }, 3)).toBe(true);
    expect(taleFitsLearnerLevel({ hsk: 3 }, 3)).toBe(true);
  });
});

describe('pickTalePathStep', () => {
  const breakfast = 'breakfast';

  it('stays off the newcomer path', () => {
    expect(pickTalePathStep({
      snapshot: { srsMap: {}, itemsStudied: 4, hskFocusLevel: 1 },
      releasedIds: [breakfast],
      readIds: [],
      readAt: {},
    })).toBeNull();
  });

  it('puts an unread released tale on a mature path', () => {
    const step = pickTalePathStep({
      snapshot: { srsMap: {}, itemsStudied: 40, hskFocusLevel: 1 },
      daySeed: 2,
      releasedIds: [breakfast],
      readIds: [],
      readAt: {},
    });
    expect(step.key).toBe(PATH_TALES_TODAY);
    expect(step.launch).toEqual({ kind: 'tale', opts: { taleId: breakfast } });
    expect(step.title).toBe('Read the {zh} ({en}) tale');
    expect(step.titleParams).toMatchObject({ zh: '早饭', en: 'Breakfast' });
    expect(step.blurb).toMatch(/words you already know/i);
    expect(step.title).not.toMatch(/Re-read/);
  });

  it('does not reread an HSK 1 tale for an HSK 3 focus', () => {
    expect(pickTalePathStep({
      snapshot: { srsMap: {}, itemsStudied: 80, hskFocusLevel: 3 },
      daySeed: 2,
      releasedIds: [breakfast],
      readIds: [breakfast],
      readAt: { [breakfast]: 1 },
    })).toBeNull();
  });

  it('rereads a stale same-level tale on even day seeds', () => {
    const weekAgo = Date.now() - 8 * 24 * 60 * 60 * 1000;
    const even = pickTalePathStep({
      snapshot: { srsMap: {}, itemsStudied: 40, hskFocusLevel: 1 },
      daySeed: 2,
      now: Date.now(),
      releasedIds: [breakfast],
      readIds: [breakfast],
      readAt: { [breakfast]: weekAgo },
    });
    expect(even?.title).toMatch(/Re-read/);
    const odd = pickTalePathStep({
      snapshot: { srsMap: {}, itemsStudied: 40, hskFocusLevel: 1 },
      daySeed: 3,
      now: Date.now(),
      releasedIds: [breakfast],
      readIds: [breakfast],
      readAt: { [breakfast]: weekAgo },
    });
    expect(odd).toBeNull();
    expect(even.title).toBe('Re-read the {zh} ({en}) tale');
  });
});

describe('talePathCopy', () => {
  it('names the tale in Chinese and English', () => {
    const copy = talePathCopy({ title: '买东西', titleEn: 'Shopping', topic: 'shopping' });
    expect(copy.title).toBe('Read the {zh} ({en}) tale');
    expect(copy.titleParams).toEqual({ zh: '买东西', en: 'Shopping' });
    expect(copy.blurb).toMatch(/words you already know/);
    expect(copy.blurbParams.topic).toBe('shopping');
  });
});

describe('Today path is frozen for the local day', () => {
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

  it('keeps the morning proposal, without adding later refresh work', async () => {
    const { VOCAB_BY_ID } = await import('../constants/vocabData.js');
    const forgottenId = Object.keys(VOCAB_BY_ID).find((id) => VOCAB_BY_ID[id].hsk === 1);
    const forgottenSrsMap = { [forgottenId]: { everCorrect: true } };

    // No refresh work when the plan is first proposed.
    const morning = getTodayPathSteps({
      snapshot: { srsMap: {}, itemsStudied: 20, studiedEverCount: 20, hsk: [1, 2, 3] },
      daySeed: 20260805,
    });
    expect(morning.map((s) => s.key)).not.toContain('refresh');

    // A new lapse this afternoon belongs to tomorrow, not the list in front of
    // the learner today.
    const afterNewLapse = getTodayPathSteps({
      snapshot: { srsMap: forgottenSrsMap, itemsStudied: 20, studiedEverCount: 20, hsk: [1, 2, 3] },
      daySeed: 20260805,
    });
    expect(afterNewLapse.map((s) => s.key)).not.toContain('refresh');

    // Work in the morning proposal stays while it is still startable.
    localStorage.clear();
    const withBacklog = getTodayPathSteps({
      snapshot: { srsMap: forgottenSrsMap, itemsStudied: 20, studiedEverCount: 20, hsk: [1, 2, 3] },
      daySeed: 20260805,
    });
    expect(withBacklog.map((s) => s.key)).toContain('refresh');
    const afterClearing = getTodayPathSteps({
      snapshot: { srsMap: {}, itemsStudied: 20, studiedEverCount: 20, hsk: [1, 2, 3] },
      daySeed: 20260805,
    });
    // Once the backlog is gone the row would only toast "Nothing to refresh",
    // so it is swapped for a startable step instead of becoming a dead end.
    expect(afterClearing.map((s) => s.key)).not.toContain('refresh');
    expect(afterClearing).toHaveLength(withBacklog.length);
  });

  it('returns the first unchecked item for the hero CTA', () => {
    const snapshot = { srsMap: {}, itemsStudied: 20, studiedEverCount: 20, hsk: [1] };
    const plan = getTodayPathSteps({ snapshot, daySeed: 20260805 });
    expect(firstOpenTodayPathStep({ snapshot, pathDone: new Set() })?.key).toBe(plan[0].key);
    expect(firstOpenTodayPathStep({ snapshot, pathDone: new Set([plan[0].key]) })?.key).toBe(plan[1].key);
  });
});

describe('resolveStudyPathContinue', () => {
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

  it('freezes the next daily phase — never a checklist drill — while a daily run is active', () => {
    const dailyRun = {
      index: 0,
      phases: [
        { kind: 'study', pathKey: 'smart-mix', label: 'Due meanings' },
        { kind: 'tones', pathKey: 'tone-gym', label: 'Tone gym' },
      ],
    };
    const meta = resolveStudyPathContinue({
      pathEarned: true,
      dailyRun,
      snapshot: { srsMap: {}, itemsStudied: 80, studiedEverCount: 80, hsk: [1] },
      pathDone: new Set(),
    });
    expect(meta.cta).toBe('Continue · Tone gym');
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
          { kind: 'tones', pathKey: 'tone-gym', label: 'Tone gym' },
        ],
      },
      snapshot: { srsMap: {}, itemsStudied: 80, hsk: [1] },
      pathDone: new Set(),
    });
    expect(meta).toBeNull();
  });

  it('offers no path-continue CTA for the same unfinished Smart Mix row', () => {
    const meta = resolveStudyPathContinue({
      pathEarned: false,
      dailyRun: null,
      snapshot: { srsMap: {}, itemsStudied: 20, studiedEverCount: 20, hsk: [1] },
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

  it('leads back to Today once the session finished the last open step', () => {
    const d = new Date();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    localStorage.setItem(`hanzi_today_path_plan_v14_${d.getFullYear()}-${month}-${day}`, JSON.stringify([
      { key: 'smart-mix', title: 'Smart Mix', launch: { kind: 'daily' } },
      { key: 'drill-cloze', title: 'Cloze', launch: { kind: 'study', opts: { focusDrill: 'cloze' } } },
    ]));
    const meta = resolveStudyPathContinue({
      pathEarned: true,
      dailyRun: null,
      focusDrill: 'cloze',
      pathKeyOverride: 'drill-cloze',
      snapshot: { srsMap: {}, itemsStudied: 200, studiedEverCount: 200, hsk: [1] },
      pathDone: new Set(['smart-mix']),
    });
    expect(meta).toEqual({
      eyebrow: "Today's path is done", cta: 'Back to Today', action: { type: 'path-done' },
    });
  });

  it('uses the exact launched path row key when looking ahead from Results', () => {
    const d = new Date();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const key = `hanzi_today_path_plan_v14_${d.getFullYear()}-${month}-${day}`;
    localStorage.setItem(key, JSON.stringify([
      { key: 'smart-mix', title: 'Smart Mix', launch: { kind: 'daily' } },
      { key: 'drill-grammar', title: 'Grammar points', launch: { kind: 'study', opts: { focusDrill: 'grammar' } } },
      { key: 'drill-cloze', title: 'Cloze', launch: { kind: 'study', opts: { focusDrill: 'cloze' } } },
    ]));

    const meta = resolveStudyPathContinue({
      pathEarned: true,
      dailyRun: null,
      focusDrill: 'grammar',
      pathKeyOverride: 'drill-grammar',
      snapshot: { srsMap: {}, itemsStudied: 200, studiedEverCount: 200, hsk: [1] },
      pathDone: new Set(['smart-mix']),
    });

    expect(meta.action.step.key).toBe('drill-cloze');
  });
});
