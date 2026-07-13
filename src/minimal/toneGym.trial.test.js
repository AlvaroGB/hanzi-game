import { describe, it, expect } from 'vitest';
import { buildToneTrial, buildSoundTrial, buildTrial, buildPairTrial } from './ToneGym.jsx';
import { SYLLABLES, TONE_SETS, SOUND_SETS, PAIR_PATTERNS, TONE_PAIRS } from '../constants/toneDrills.js';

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

  it('sound trials always carry their contrast + setId (ledger attribution)', () => {
    for (let i = 0; i < 300; i++) {
      const t = buildTrial(4, null);
      if (t.kind !== 'sound') continue;
      expect(t.contrast === 'initial' || t.contrast === 'final').toBe(true);
      expect(SOUND_SETS.some(s => s.id === t.setId)).toBe(true);
    }
  });
});

describe('buildPairTrial', () => {
  const firstTone = (p) => p.split('-')[0];

  it('is a valid pattern-discrimination trial: target present, options ⊆ PAIR_PATTERNS, unique, count honoured', () => {
    for (const n of [2, 3, 4]) {
      for (let i = 0; i < 60; i++) {
        const t = buildPairTrial(n, null);
        expect(t.kind).toBe('pair');
        expect(t.options).toContain(t.target);
        expect(t.options.length).toBe(n);
        expect(new Set(t.options).size).toBe(t.options.length);       // unique
        for (const opt of t.options) expect(PAIR_PATTERNS).toContain(opt);
        // The word metadata drives the audio + reveal.
        expect(t.audioId).toBe('pair-' + t.wordId);
        expect(TONE_PAIRS.some(w => w.id === t.wordId && w.pattern === t.target)).toBe(true);
      }
    }
  });

  it('never co-offers a sandhi-equivalent pattern (3-3 ↔ 2-3 are audibly identical)', () => {
    for (let i = 0; i < 400; i++) {
      const t = buildPairTrial(4, null);
      if (t.target === '3-3') expect(t.options).not.toContain('2-3');
      if (t.target === '2-3') expect(t.options).not.toContain('3-3');
    }
  });

  it('prefers foils that share the target\'s first tone (distributional)', () => {
    let shared = 0;
    let total = 0;
    for (let i = 0; i < 500; i++) {
      const t = buildPairTrial(2, null);                              // 2-option → exactly one foil
      const foil = t.options.find(o => o !== t.target);
      total++;
      if (firstTone(foil) === firstTone(t.target)) shared++;
    }
    // Every target has ≥1 same-first-tone foil available, so the preference should
    // dominate (well above the ~1/4 chance uniform picking would give).
    expect(shared / total).toBeGreaterThan(0.85);
  });
});

describe('buildTrial curriculum bias', () => {
  it('excludes pair trials entirely while [tones, initials] is the active bias', () => {
    for (let i = 0; i < 600; i++) {
      const t = buildTrial(4, null, ['tones', 'initials']);
      expect(t.kind).not.toBe('pair');
    }
  });

  it('excludes pair trials while [finals] is the active bias', () => {
    for (let i = 0; i < 400; i++) {
      const t = buildTrial(4, null, ['finals']);
      expect(t.kind).not.toBe('pair');
    }
  });

  it('folds pair trials back in once mastered (no bias)', () => {
    const kinds = new Set();
    for (let i = 0; i < 400; i++) kinds.add(buildTrial(4, null, null).kind);
    expect(kinds.has('pair')).toBe(true);
  });
});

describe('buildTrial focus mode', () => {
  it('pins ≥80% of trials to a focused sound contrast', () => {
    let onFocus = 0;
    const N = 800;
    for (let i = 0; i < N; i++) {
      const t = buildTrial(4, null, null, 'c:zh-z');
      if (t.kind === 'sound' && t.setId === 'zh-z') onFocus++;
    }
    expect(onFocus / N).toBeGreaterThan(0.72);   // ~80% expected, allow variance
  });

  it('pins ≥80% of trials to a focused tone', () => {
    let onFocus = 0;
    const N = 800;
    for (let i = 0; i < N; i++) {
      const t = buildTrial(4, null, null, 'tone:3');
      if (t.kind === 'tone' && SYLLABLES[t.target].tone === 3) onFocus++;
    }
    expect(onFocus / N).toBeGreaterThan(0.72);
  });

  it('pins ≥80% of trials to a focused tone-pair pattern', () => {
    let onFocus = 0;
    const N = 800;
    for (let i = 0; i < N; i++) {
      const t = buildTrial(4, null, null, 'pair:3-3');
      if (t.kind === 'pair' && t.target === '3-3') onFocus++;
    }
    expect(onFocus / N).toBeGreaterThan(0.72);
  });
});
