import { describe, it, expect } from 'vitest';
import { fmtNext } from './Library.jsx';

const now = Date.now();
const min = 60 * 1000, hr = 60 * min, day = 24 * hr;

describe('fmtNext', () => {
  it('returns null for falsy / unseen timestamps', () => {
    expect(fmtNext(0)).toBe(null);
    expect(fmtNext(null)).toBe(null);
    expect(fmtNext(undefined)).toBe(null);
  });

  it('rejects garbage inputs (NaN, negative, non-finite)', () => {
    expect(fmtNext(NaN)).toBe(null);
    expect(fmtNext(-100)).toBe(null);
    expect(fmtNext(Infinity)).toBe(null); // non-finite → guarded to null
  });

  it('shows "Due now" for past due', () => {
    expect(fmtNext(now - hr)).toBe('Due now');
  });

  it('keeps minutes / hours / short days', () => {
    expect(fmtNext(now + 5 * min)).toBe('In 5 min');
    expect(fmtNext(now + 3 * hr)).toBe('In 3 h');
    expect(fmtNext(now + 10 * day)).toBe('In 10 d');
  });

  it('formats month-scale spans in months', () => {
    expect(fmtNext(now + 90 * day)).toBe('In 3 mo');
    expect(fmtNext(now + 180 * day)).toBe('In 6 mo');
  });

  it('formats year-scale spans in years', () => {
    expect(fmtNext(now + 400 * day)).toBe('In 1 yr');
    expect(fmtNext(now + 800 * day)).toBe('In 2 yr');
  });

  it('never emits a many-digit day count for an absurd future timestamp', () => {
    const out = fmtNext(now + 2032836337029475 * day);
    expect(out).toBe('In 99 yr');
    expect(out).not.toMatch(/\d{4,}/); // no 4+ digit number ever reaches the UI
  });
});
