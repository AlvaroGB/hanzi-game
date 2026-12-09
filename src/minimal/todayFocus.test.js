import { describe, it, expect, beforeEach } from 'vitest';
import {
  nextFocusSkills,
  focusLocked,
  buildFocusedPlan,
  applyTodayFocus,
  readFocusSkills,
  FOCUS_STORAGE_PREFIX,
} from './todayFocus.js';
import { getTodayPathSteps } from './todayPath.js';
import { markPathStepDone, clearPathDone } from './pathProgress.js';

const step = (key) => ({
  key,
  title: key,
  launch: { kind: 'study', opts: {} },
});

describe('nextFocusSkills', () => {
  it('keeps at most two skills and drops the oldest', () => {
    expect(nextFocusSkills([], 'recall')).toEqual(['recall']);
    expect(nextFocusSkills(['recall'], 'reading')).toEqual(['recall', 'reading']);
    expect(nextFocusSkills(['recall', 'reading'], 'listening')).toEqual(['reading', 'listening']);
  });

  it('removes a skill that is tapped again and clears on Balanced', () => {
    expect(nextFocusSkills(['recall', 'reading'], 'recall')).toEqual(['reading']);
    expect(nextFocusSkills(['recall', 'reading'], 'balanced')).toEqual([]);
    expect(nextFocusSkills(['recall'], null)).toEqual([]);
  });
});

describe('focusLocked', () => {
  const steps = ['a', 'b', 'c', 'd', 'e'].map(step);

  it('locks at half done and marks a finished path', () => {
    expect(focusLocked(steps, new Set(['a', 'b'])).locked).toBe(false);
    expect(focusLocked(steps, new Set(['a', 'b', 'c'])).locked).toBe(true);
    expect(focusLocked(steps, new Set(['a', 'b', 'c', 'd', 'e'])).finished).toBe(true);
  });
});

describe('buildFocusedPlan', () => {
  const base = ['smart-mix', 'refresh', 'vocab', 'grammar-due', 'sounds'].map(step);

  it('keeps finished steps and does not grow the path', () => {
    const plan = buildFocusedPlan({
      base,
      current: base,
      doneKeys: ['smart-mix'],
      skills: ['recall', 'reading'],
      len: base.length,
      skillQueues: {
        recall: [step('focus-recall'), step('drill-recall')],
        reading: [step('focus-reading'), step('drill-reading')],
      },
    });
    expect(plan.map((s) => s.key)).toEqual([
      'smart-mix',
      'focus-recall',
      'focus-reading',
      'drill-recall',
      'drill-reading',
    ]);
    expect(plan).toHaveLength(base.length);
  });

  it('restores the base path when Balanced is chosen', () => {
    const current = [step('smart-mix'), step('focus-recall'), step('focus-reading')];
    const plan = buildFocusedPlan({
      base,
      current,
      doneKeys: ['smart-mix'],
      skills: [],
      len: base.length,
      skillQueues: {},
    });
    expect(plan.map((s) => s.key)).toEqual(base.map((s) => s.key));
  });

  it('does not put an unchosen skill ahead of the chosen ones', () => {
    const plan = buildFocusedPlan({
      base,
      current: base,
      doneKeys: [],
      skills: ['listening'],
      len: 3,
      skillQueues: {
        listening: [step('focus-listening'), step('drill-listening'), step('drill-listen-sentence')],
      },
    });
    expect(plan.map((s) => s.key)).toEqual([
      'focus-listening',
      'drill-listening',
      'drill-listen-sentence',
    ]);
  });
});

describe('applyTodayFocus', () => {
  beforeEach(() => {
    localStorage.clear();
    clearPathDone();
  });

  it('stores a local preference and swaps remaining steps without growing', () => {
    const snapshot = { srsMap: {}, itemsStudied: 0, hsk: [1] };
    const before = getTodayPathSteps({ snapshot });
    const srsKeys = Object.keys(localStorage).filter((k) => k.startsWith('hanziSamurai'));
    expect(applyTodayFocus(['recall', 'reading', 'listening'], snapshot)).toBe(true);
    expect(readFocusSkills()).toEqual(['reading', 'listening']);
    const after = getTodayPathSteps({ snapshot });
    expect(after.length).toBe(before.length);
    expect(after.some((s) => s.key === 'focus-reading' || s.key === 'focus-listening')).toBe(true);
    const stored = JSON.parse(localStorage.getItem(`${FOCUS_STORAGE_PREFIX}${dayKey()}`));
    expect(stored.skills).toEqual(['reading', 'listening']);
    expect(stored.len).toBe(before.length);
    expect(Object.keys(localStorage).filter((k) => k.startsWith('hanziSamurai'))).toEqual(srsKeys);
  });

  it('refuses a change once half the path is done', () => {
    const snapshot = { srsMap: {}, itemsStudied: 40, hsk: [1, 2, 3] };
    const steps = getTodayPathSteps({ snapshot });
    const need = Math.ceil(steps.length / 2);
    steps.slice(0, need).forEach((s) => markPathStepDone(s.key));
    expect(applyTodayFocus(['recall'], snapshot)).toBe(false);
    expect(readFocusSkills()).toEqual([]);
    expect(getTodayPathSteps({ snapshot }).map((s) => s.key)).toEqual(steps.map((s) => s.key));
  });
});

function dayKey() {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}
