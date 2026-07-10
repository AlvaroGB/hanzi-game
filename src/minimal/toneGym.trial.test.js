import { describe, it, expect } from 'vitest';
import { buildTrial } from './ToneGym.jsx';
import { SYLLABLES, TONE_SETS, SOUND_SETS } from '../constants/toneDrills.js';

// buildTrial is the pure core of the Tone Gym drill: given an exercise + option
// count, it returns a target syllable and the options shown (one of which is the
// target). These invariants are what keep the drill honest.
describe('buildTrial — tones', () => {
  it('returns exactly N options, all sharing the target base, including the target', () => {
    for (const n of [2, 3, 4]) {
      for (let i = 0; i < 40; i++) {
        const { target, options } = buildTrial('tones', n, null);
        expect(options).toContain(target);
        expect(options.length).toBe(n);
        // Every option is the same base syllable, differing only by tone.
        const base = SYLLABLES[target].base;
        for (const id of options) expect(SYLLABLES[id].base).toBe(base);
        // No duplicate options.
        expect(new Set(options).size).toBe(options.length);
        // The base must be a real tone set.
        expect(TONE_SETS.some(s => s.id === base)).toBe(true);
      }
    }
  });
});

describe('buildTrial — sounds', () => {
  it('returns a real minimal pair (2 options) containing the target', () => {
    for (let i = 0; i < 60; i++) {
      const { target, options } = buildTrial('sounds', 2, null);
      expect(options.length).toBe(2);
      expect(options).toContain(target);
      // The two options must be exactly one SOUND_SETS pair. A syllable can belong
      // to more than one pair (e.g. shan1 ∈ s-sh AND an-ang), so match against ANY
      // set whose options equal what was returned, not just the first found.
      const sorted = [...options].sort();
      const matches = SOUND_SETS.some(s => s.options.includes(target)
        && JSON.stringify([...s.options].sort()) === JSON.stringify(sorted));
      expect(matches).toBe(true);
    }
  });
});
