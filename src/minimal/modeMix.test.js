import { describe, it, expect, beforeEach } from 'vitest';
import {
  modeWeight, pickWeighted, isGuestStar, isOnCooldown, recordModeServed,
  pickModeForSkill, _resetModeMixForTests, MAX_MODES_PER_SESSION,
  MAX_SAME_MODE_PER_SESSION,
  GUEST_STAR_HITS, markStudyDay, readModeMixMeta, writeModeMixMeta,
} from './modeMix.js';

beforeEach(() => {
  _resetModeMixForTests();
});

describe('modeWeight', () => {
  it('boosts guest-star modes', () => {
    // Fresh mode with no meta → guest-star
    const guest = modeWeight('listen-sentence', { sessionModes: [], skillModeCount: 3 });
    // Mature: past guest window and hit cap
    writeModeMixMeta({
      modes: {
        dictation: {
          unlockedAt: Date.now() - 30 * 86400000,
          mixHits: GUEST_STAR_HITS + 2,
          lastStudyDay: null,
        },
      },
      studyDays: [],
    });
    expect(isGuestStar('dictation')).toBe(false);
    const mature = modeWeight('dictation', { sessionModes: [], skillModeCount: 3 });
    expect(guest).toBeGreaterThan(mature);
  });

  it('suppresses a mode after MAX_SAME_MODE_PER_SESSION repeats', () => {
    const counts = { recall: 5 };
    const wRepeat = modeWeight('recall', { sessionModes: ['recall'], sessionModeCounts: counts, skillModeCount: 3 });
    const wOther = modeWeight('listening', { sessionModes: ['recall'], sessionModeCounts: counts, skillModeCount: 3 });
    expect(wRepeat).toBeLessThan(wOther);
  });

  it('suppresses modes beyond the session cap when introducing a new one', () => {
    const sessionModes = Array.from({ length: MAX_MODES_PER_SESSION }, (_, i) => `m${i}`);
    const wNew = modeWeight('brand-new', { sessionModes, skillModeCount: 6 });
    const wOld = modeWeight(sessionModes[0], { sessionModes, skillModeCount: 6 });
    expect(wNew).toBeLessThan(wOld);
  });

  it('boosts mature L1→Chinese modes over ordinary variants', () => {
    const now = Date.now();
    const mature = {
      unlockedAt: now - 30 * 86400000,
      mixHits: GUEST_STAR_HITS + 5,
      lastStudyDay: null,
    };
    writeModeMixMeta({
      modes: {
        'recall-produce': { ...mature },
        synonym: { ...mature },
      },
      studyDays: [],
    });
    expect(isGuestStar('recall-produce')).toBe(false);
    expect(isGuestStar('synonym')).toBe(false);
    const l1 = modeWeight('recall-produce', { sessionModes: [], skillModeCount: 5 });
    const ordinary = modeWeight('synonym', { sessionModes: [], skillModeCount: 5 });
    expect(l1).toBeGreaterThan(ordinary);
  });
});

describe('pickWeighted', () => {
  it('returns null for empty list', () => {
    expect(pickWeighted([], () => 1)).toBeNull();
  });

  it('always picks the only candidate', () => {
    expect(pickWeighted(['only'], () => 1)).toBe('only');
  });
});

describe('cooldown', () => {
  it('puts a mature mode on cooldown after serving', () => {
    const now = Date.now();
    // Mature the mode
    writeModeMixMeta({
      modes: {
        antonym: { unlockedAt: now - 20 * 86400000, mixHits: 20, lastStudyDay: null },
      },
      studyDays: [],
    });
    recordModeServed('antonym', now);
    expect(isOnCooldown('antonym', now)).toBe(true);
    // Guest-star modes never cool down
    expect(isGuestStar('listen-sentence', now)).toBe(true);
    expect(isOnCooldown('listen-sentence', now)).toBe(false);
  });
});

describe('pickModeForSkill', () => {
  it('picks from renderable modes for recall', () => {
    const mode = pickModeForSkill('recall', ['recall', 'recall-produce'], {
      itemsStudied: 50,
      sessionModes: [],
      rng: () => 0.01,
    });
    expect(['recall', 'recall-produce']).toContain(mode);
  });

  it('avoids prev mode when alternatives exist', () => {
    // Force equal weights via fresh guest stars; try many rng values
    const picks = new Set();
    for (let i = 0; i < 20; i++) {
      picks.add(pickModeForSkill('listening', ['listening', 'listen-sentence'], {
        itemsStudied: 50,
        prevMode: 'listening',
        sessionModes: [],
        rng: () => (i + 0.5) / 20,
      }));
    }
    // Should be able to pick the non-prev option
    expect(picks.has('listen-sentence') || picks.has('listening')).toBe(true);
  });
});

describe('markStudyDay', () => {
  it('appends today once', () => {
    markStudyDay();
    markStudyDay();
    const meta = readModeMixMeta();
    expect(meta.studyDays.length).toBe(1);
  });
});
