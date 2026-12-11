// Property test: across a grid of card states and every skill track,
// Missed < Tough <= Got it < Easy (Easy may only equal Got it at the cap).
import { describe, expect, it } from 'vitest';
import {
  ALL_SKILLS, SKILL_SRS_PARAMS, MAX_INTERVAL_DAYS, newSrsCard, sm2Update, sm2UpdateTuned,
} from './srs.js';

const Q = { again: 1, hard: 3, good: 4, easy: 5 };

function states(skill) {
  const base = newSrsCard(skill);
  const out = [['new', base]];
  for (const reps of [1, 2]) out.push([`learning rep ${reps}`, { ...base, repetitions: reps, interval: reps === 1 ? 1 : 3 }]);
  for (const interval of [0, 1, 2, 3, 6, 10, 30, 90, 200, 300, 364, MAX_INTERVAL_DAYS]) {
    for (const easeFactor of [1.1, 1.3, 1.6, 2.0, 2.5, 2.9]) {
      for (const repetitions of [2, 5, 12]) {
        out.push([`rev i=${interval} e=${easeFactor} r=${repetitions}`, { ...base, repetitions, interval, easeFactor }]);
      }
    }
  }
  return out;
}

function check(days, label) {
  expect(days.again, label).toBe(0);
  expect(days.again, label).toBeLessThan(days.hard);
  expect(days.hard, label).toBeLessThanOrEqual(days.good);
  if (days.good === MAX_INTERVAL_DAYS) expect(days.easy, label).toBe(MAX_INTERVAL_DAYS);
  else expect(days.easy, label).toBeGreaterThan(days.good);
  expect(days.easy, label).toBeLessThanOrEqual(MAX_INTERVAL_DAYS);
}

describe('Easy always schedules further out than Got it', () => {
  for (const skill of ALL_SKILLS) {
    it(`${skill}: monotonic over the state grid`, () => {
      for (const [name, card] of states(skill)) {
        const days = Object.fromEntries(Object.entries(Q).map(([k, q]) =>
          [k, sm2UpdateTuned(card, q, SKILL_SRS_PARAMS[skill]).interval]));
        check(days, `${skill} ${name}`);
      }
    });
  }

  it('legacy sm2Update (grammar) follows the same rule', () => {
    for (const [name, card] of states(null)) {
      const days = Object.fromEntries(Object.entries(Q).map(([k, q]) => [k, sm2Update(card, q).interval]));
      check(days, `legacy ${name}`);
    }
  });

  it('a new recall word graduates to 4 days on Easy (Got it: 1 day)', () => {
    const c = newSrsCard('recall');
    expect(sm2UpdateTuned(c, 4, SKILL_SRS_PARAMS.recall).interval).toBe(1);
    expect(sm2UpdateTuned(c, 5, SKILL_SRS_PARAMS.recall).interval).toBe(4);
  });

  it('Easy still boosts ease more than Got it', () => {
    const c = { ...newSrsCard('recall'), repetitions: 3, interval: 8 };
    const p = SKILL_SRS_PARAMS.recall;
    expect(sm2UpdateTuned(c, 5, p).easeFactor).toBeGreaterThan(sm2UpdateTuned(c, 4, p).easeFactor);
  });
});

describe('after an Easy graduation', () => {
  it('the next Got it never shrinks the interval', async () => {
    const { sm2UpdateTuned } = await import('./srs.js');
    const fresh = { repetitions: 0, interval: 0, easeFactor: 2.5 };
    for (const skill of ['recall', 'recognition', 'listening', 'production', 'phonetics', 'writing']) {
      const afterEasy = sm2UpdateTuned(fresh, 5, skill);
      const afterGood = sm2UpdateTuned(afterEasy, 4, skill);
      expect(afterGood.interval).toBeGreaterThanOrEqual(afterEasy.interval);
    }
  });
});
