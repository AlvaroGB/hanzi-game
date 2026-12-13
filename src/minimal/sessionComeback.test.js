import { describe, expect, it } from 'vitest';
import { sessionComeback, comebackLine, dayOffset } from './sessionComeback.js';

const NOW = new Date(2026, 11, 10, 15, 0, 0).getTime();
const DAY = 86400000;
const taught = () => ({ introduced: true, lastSeen: NOW - 1000, recall: { repetitions: 0, nextReview: 0, lastSeen: NOW - 1000 } });
const graded = (inDays, lastSeen = NOW - 1000) => ({
  introduced: true,
  lastSeen,
  recall: { repetitions: 1, nextReview: NOW + inDays * DAY, lastSeen },
  reading: { repetitions: 0, nextReview: 0, lastSeen: 0 },
});

describe('dayOffset', () => {
  it('counts calendar days, not 24h blocks', () => {
    expect(dayOffset(NOW + 60_000, NOW)).toBe(0);
    expect(dayOffset(new Date(2026, 11, 11, 8).getTime(), NOW)).toBe(1);
    expect(dayOffset(NOW - DAY, NOW)).toBe(0);
  });
});

describe('sessionComeback', () => {
  it('says next session when every word was only taught', () => {
    const met = ['谢谢', '再见', '对不起'].map((hanzi) => ({ hanzi, introduced: true }));
    const srsMap = Object.fromEntries(met.map((m) => [m.hanzi, taught()]));
    const plan = sessionComeback(met, srsMap, {}, NOW);
    expect(plan).toEqual({ n: 3, kind: 'next', days: 0 });
    expect(comebackLine(plan)).toBe('These 3 meanings come back in your next session');
  });

  it('names one day when every word lands on it', () => {
    const met = [{ hanzi: '你' }, { hanzi: '好' }];
    const srsMap = { 你: graded(1), 好: graded(1) };
    expect(comebackLine(sessionComeback(met, srsMap, {}, NOW))).toBe('These 2 meanings come back tomorrow');
  });

  it('spreads over the furthest day', () => {
    const met = [{ hanzi: '你' }, { hanzi: '好' }, { hanzi: '是' }];
    const srsMap = { 你: graded(1), 好: graded(3), 是: taught() };
    expect(comebackLine(sessionComeback(met, srsMap, {}, NOW))).toBe('These 3 meanings come back over the next 3 days');
  });

  it('uses the singular for one word', () => {
    expect(comebackLine(sessionComeback([{ hanzi: '你' }], { 你: graded(4) }, {}, NOW)))
      .toBe('This meaning comes back in 4 days');
  });

  it('picks the meaning touched most recently and skips unknown ids', () => {
    const met = [{ hanzi: '坏' }, { hanzi: '把' }];
    const srsMap = { 坏: graded(9, NOW - 5 * DAY), 坏_broken: graded(1) };
    const plan = sessionComeback(met, srsMap, { 坏: ['坏', '坏_broken'] }, NOW);
    expect(plan).toEqual({ n: 1, kind: 'tomorrow', days: 1 });
  });

  it('returns null with nothing to say', () => {
    expect(sessionComeback([], {}, {}, NOW)).toBeNull();
    expect(comebackLine(null)).toBe('');
  });
});
