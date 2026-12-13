import { describe, expect, it } from 'vitest';
import { DRILLS, drillFocusAt, getDrill } from './drills.js';
import { unlockProgress, unlockMilestone, dailyCountBefore } from './sessionResultsData.js';

const byFocus = (at) => DRILLS.find((d) => d.status === 'live' && drillFocusAt(d) === at);

describe('unlockProgress', () => {
  it('measures one rung of the ladder so the bar and "N to go" agree', () => {
    // The owner's case: 809 studied, Word families at 950, Register opened at 800.
    // From 0 this drew an 85% bar beside "141 more" — contradictory.
    const wf = getDrill('word-family');
    expect(drillFocusAt(wf)).toBe(950);
    const p = unlockProgress(wf, 809);
    expect(p.left).toBe(141);
    expect(p.from).toBe(800);
    expect(p.total).toBe(950);
    expect(p.ratio).toBeCloseTo(9 / 150, 5);
    expect(p.almost).toBe(false);
  });

  it('animates from the start-of-sitting count, never below the rung', () => {
    const wf = getDrill('word-family');
    expect(unlockProgress(wf, 900, { before: 860 }).fromRatio).toBeCloseTo(60 / 150, 5);
    // Started below this rung (another drill opened mid-sitting): fill from empty.
    expect(unlockProgress(wf, 820, { before: 790 }).fromRatio).toBe(0);
  });

  it('flags the last stretch as almost there', () => {
    const wf = getDrill('word-family');
    expect(unlockProgress(wf, 930).almost).toBe(true);
    expect(unlockProgress(wf, 946).almost).toBe(true);
    expect(unlockProgress(wf, 950).almost).toBe(false); // reached, not "almost"
  });
});

describe('unlockMilestone', () => {
  it('names the drill a sitting unlocked and the next one to chase', () => {
    const m = unlockMilestone(50, 60);
    expect(m.justUnlocked).toBe(byFocus(55));
    expect(m.alsoUnlocked).toBe(0);
    expect(drillFocusAt(m.next)).toBe(70);
    expect(m.progress.left).toBe(10);
    expect(m.gained).toBe(10);
  });

  it('reports nothing unlocked when no rung was crossed', () => {
    const m = unlockMilestone(36, 40);
    expect(m.justUnlocked).toBeNull();
    expect(m.progress.fromRatio).toBeLessThan(m.progress.ratio);
  });

  it('counts the extra drills when one sitting crosses several rungs', () => {
    const m = unlockMilestone(20, 40);
    expect(drillFocusAt(m.justUnlocked)).toBe(35);
    expect(m.alsoUnlocked).toBe(2); // 25 and 30
  });
});

describe('dailyCountBefore', () => {
  it('subtracts the graded cards and never goes negative', () => {
    expect(dailyCountBefore(40, 14)).toBe(26);
    expect(dailyCountBefore(5, 14)).toBe(0);
  });
});
