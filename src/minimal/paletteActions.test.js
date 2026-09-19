// Unit tests for the command-palette action planner (bug-hunt #6).
//
// The invariant under test: whenever the palette fires while a study or Bloom
// session is active, the planner must schedule that mode's teardown FIRST, so
// its streak/rank/refresh bookkeeping runs exactly once and we never end up with
// both `studying` and `blooming` true. This is the pure core of
// handlePaletteAction in MinimalApp.jsx.
import { describe, expect, it } from 'vitest';
import { planPaletteAction, SESSION_ENTER_ACTIONS } from './paletteActions.js';

describe('planPaletteAction', () => {
  it('exits nothing when no session is active', () => {
    expect(planPaletteAction('study', { studying: false, blooming: false }))
      .toEqual({ exit: null, enter: 'study' });
    expect(planPaletteAction('library', {}))
      .toEqual({ exit: null, enter: 'library' });
  });

  it('exits the study session before entering any new mode', () => {
    // Starting Bloom mid-study: study teardown must run first (else both flags
    // could be true and Study resumes a restarted Bloom on exit).
    expect(planPaletteAction('bloom', { studying: true }))
      .toEqual({ exit: 'study', enter: 'bloom' });
    // Re-selecting study mid-study is a clean restart, not a no-op: exit first so
    // the session word baseline is committed before re-baselining.
    expect(planPaletteAction('study', { studying: true }))
      .toEqual({ exit: 'study', enter: 'study' });
    // Leaving to a plain tab still tears the session down.
    expect(planPaletteAction('library', { studying: true }))
      .toEqual({ exit: 'study', enter: 'library' });
  });

  it('exits the bloom session before entering any new mode', () => {
    // Starting study mid-Bloom: Bloom teardown must run first — the original bug.
    expect(planPaletteAction('study', { blooming: true }))
      .toEqual({ exit: 'bloom', enter: 'study' });
    expect(planPaletteAction('weak', { blooming: true }))
      .toEqual({ exit: 'bloom', enter: 'weak' });
    expect(planPaletteAction('teahouse', { blooming: true }))
      .toEqual({ exit: 'bloom', enter: 'teahouse' });
  });

  it('never exits both modes and never both-active (single-mode invariant)', () => {
    // Defensive: if both flags were somehow set, only one teardown is planned
    // (study wins), so we never double-run teardown.
    const plan = planPaletteAction('stats', { studying: true, blooming: true });
    expect(plan.exit).toBe('study');
    expect(plan.enter).toBe('stats');
  });

  it('preserves the entered action key verbatim', () => {
    for (const key of ['study', 'weak', 'bloom', 'tones', 'sounds', 'library', 'characters', 'tales', 'teahouse', 'stats', 'settings', 'teacher', 'admin']) {
      expect(planPaletteAction(key, {}).enter).toBe(key);
    }
  });

  it('exits an active study session when jumping to Tone Gym or the Sound Map', () => {
    // Both the ear-training session ('tones') and the Sound Map tab ('sounds')
    // must tear the study session down first, so its streak/rank bookkeeping runs
    // exactly once before the new destination takes over.
    expect(planPaletteAction('tones', { studying: true }))
      .toEqual({ exit: 'study', enter: 'tones' });
    expect(planPaletteAction('sounds', { studying: true }))
      .toEqual({ exit: 'study', enter: 'sounds' });
    // Same from a Bloom session.
    expect(planPaletteAction('tones', { blooming: true }))
      .toEqual({ exit: 'bloom', enter: 'tones' });
    expect(planPaletteAction('sounds', { blooming: true }))
      .toEqual({ exit: 'bloom', enter: 'sounds' });
  });

  it('classifies Tone Gym as a session-enter action and the Sound Map as a tab switch', () => {
    // Tone Gym is a full-screen standalone flow (like Bloom); the Sound Map just
    // switches the Library tab, so it is deliberately NOT a session-enter action.
    expect(SESSION_ENTER_ACTIONS.has('tones')).toBe(true);
    expect(SESSION_ENTER_ACTIONS.has('notebook')).toBe(true);
    expect(SESSION_ENTER_ACTIONS.has('sounds')).toBe(false);
  });

  it('exits Tone Gym / Notebook / Mock Exam before starting another session', () => {
    expect(planPaletteAction('study', { toneGym: true }))
      .toEqual({ exit: 'tones', enter: 'study' });
    expect(planPaletteAction('bloom', { notebookCopy: true }))
      .toEqual({ exit: 'notebook', enter: 'bloom' });
    expect(planPaletteAction('study', { mockExam: true }))
      .toEqual({ exit: 'exam', enter: 'study' });
    expect(planPaletteAction('library', { toneGym: true }))
      .toEqual({ exit: 'tones', enter: 'library' });
  });
});
