import { describe, expect, it } from 'vitest';
import { getDrill } from './drills.js';
import { drillIntroDetails, drillJobLine, drillPickLine } from './drillIntro.js';

describe('drillIntroDetails', () => {
  it('is empty on a repeat launch', () => {
    const d = getDrill('listening');
    expect(drillIntroDetails(d, { first: false })).toEqual({ skills: [], lines: [] });
  });

  it('names skills, job, and selection on first launch', () => {
    const d = getDrill('listening');
    const details = drillIntroDetails(d, { first: true });
    expect(details.skills.map((s) => s.key)).toContain('listening');
    expect(details.lines[0]).toMatch(/listen/i);
    expect(details.lines[1]).toMatch(/word/i);
  });

  it('keeps Tone Gym vocab-free', () => {
    expect(drillPickLine(getDrill('tone-gym'))).toMatch(/No vocabulary/);
    expect(drillJobLine(getDrill('say-it'))).toMatch(/say it in Chinese/i);
  });
});
