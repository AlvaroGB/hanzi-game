import { describe, it, expect } from 'vitest';
import { buildToneTrial, buildSoundTrial, buildTrial } from './ToneGym.jsx';
import { SYLLABLES, TONE_SETS, SOUND_SETS } from '../constants/toneDrills.js';

// The pure core of Tone Gym: given an option count it returns a target syllable
// and the options shown (one of which is the target). These invariants keep the
// drill honest.
describe('buildToneTrial', () => {
  it('returns N options, all sharing the target base, including the target', () => {
    for (const n of [2, 3, 4]) {
      for (let i = 0; i < 40; i++) {
        const { target, options, kind } = buildToneTrial(n, null);
        expect(kind).toBe('tone');
        expect(options).toContain(target);
        expect(options.length).toBe(n);
        const base = SYLLABLES[target].base;
        for (const id of options) expect(SYLLABLES[id].base).toBe(base);
        expect(new Set(options).size).toBe(options.length); // no dups
        expect(TONE_SETS.some(s => s.id === base)).toBe(true);
      }
    }
  });
});

describe('buildSoundTrial', () => {
  it('returns a real minimal pair (2 options) containing the target', () => {
    for (let i = 0; i < 60; i++) {
      const { target, options, kind } = buildSoundTrial(null);
      expect(kind).toBe('sound');
      expect(options.length).toBe(2);
      expect(options).toContain(target);
      const sorted = [...options].sort();
      // A syllable can belong to more than one pair (e.g. shan1 ∈ s-sh AND an-ang),
      // so match against ANY set whose options equal what was returned.
      const matches = SOUND_SETS.some(s => s.options.includes(target)
        && JSON.stringify([...s.options].sort()) === JSON.stringify(sorted));
      expect(matches).toBe(true);
    }
  });
});

describe('buildTrial (auto-mixed)', () => {
  it('mixes tone and sound trials; sound trials stay 2 options, tone trials honour the level', () => {
    const kinds = new Set();
    for (let i = 0; i < 200; i++) {
      const t = buildTrial(4, null);
      kinds.add(t.kind);
      expect(t.options).toContain(t.target);
      if (t.kind === 'sound') expect(t.options.length).toBe(2);
      else expect(t.options.length).toBeLessThanOrEqual(4);
    }
    // Over 200 trials at level 4 we should have seen both kinds.
    expect(kinds.has('tone')).toBe(true);
    expect(kinds.has('sound')).toBe(true);
  });

  it('at level 2 every trial has exactly 2 options', () => {
    for (let i = 0; i < 80; i++) {
      expect(buildTrial(2, null).options.length).toBe(2);
    }
  });
});
