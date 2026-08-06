import { describe, it, expect } from 'vitest';
import {
  SYLLABLES,
  TONE_SETS,
  SOUND_SETS,
  ALL_SYLLABLE_IDS,
  TONE_PAIRS,
  PAIR_PATTERNS,
  CONTOUR,
  patternLabel,
  patternArrows,
  soundSetFrames,
  soundSetAllIds,
} from './toneDrills.js';

// The 21 Mandarin initial consonants.
const INITIALS = [
  'b', 'p', 'm', 'f', 'd', 't', 'n', 'l', 'g', 'k', 'h',
  'j', 'q', 'x', 'zh', 'ch', 'sh', 'r', 'z', 'c', 's',
];

// Tone marks → tone number, for verifying a pair's `pattern` against its pinyin.
const TONE_MARK = {
  ā: 1, á: 2, ǎ: 3, à: 4, ē: 1, é: 2, ě: 3, è: 4, ī: 1, í: 2, ǐ: 3, ì: 4,
  ō: 1, ó: 2, ǒ: 3, ò: 4, ū: 1, ú: 2, ǔ: 3, ù: 4, ǖ: 1, ǘ: 2, ǚ: 3, ǜ: 4,
  ń: 2, ň: 3, ǹ: 4,
};
// A syllable's citation tone = the tone mark it carries, or 0 (neutral) if none.
const syllableTone = (syl) => {
  for (const ch of syl) if (TONE_MARK[ch] != null) return TONE_MARK[ch];
  return 0;
};
const patternFromPinyin = (pinyin) =>
  pinyin.trim().split(/\s+/).map(syllableTone).join('-');

describe('SYLLABLES / SOUND_SETS / TONE_SETS integrity', () => {
  it('every SOUND_SETS option/frame exists in SYLLABLES', () => {
    for (const set of SOUND_SETS) {
      for (const id of soundSetAllIds(set)) {
        expect(SYLLABLES[id], `SOUND_SETS ${set.id} → ${id}`).toBeDefined();
      }
      for (const frame of soundSetFrames(set)) {
        expect(frame.length, `${set.id} frame length`).toBeGreaterThanOrEqual(2);
      }
      // Canonical options still present and a subset of frames
      expect(set.options?.length).toBeGreaterThanOrEqual(2);
      for (const id of set.options) {
        expect(soundSetAllIds(set)).toContain(id);
      }
    }
  });

  it('every TONE_SETS option exists in SYLLABLES and matches its base+tone', () => {
    for (const set of TONE_SETS) {
      for (const id of set.options) {
        const s = SYLLABLES[id];
        expect(s, `TONE_SETS ${set.id} → ${id}`).toBeDefined();
        expect(s.base).toBe(set.id);
      }
      expect(set.options.map((id) => SYLLABLES[id].tone)).toEqual([1, 2, 3, 4]);
    }
  });

  it('ALL_SYLLABLE_IDS is exactly the keys of SYLLABLES', () => {
    expect(ALL_SYLLABLE_IDS).toEqual(Object.keys(SYLLABLES));
  });

  it('SOUND_SETS ids are unique', () => {
    const ids = SOUND_SETS.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('every one of the 21 initials appears in ≥1 initial-contrast pair', () => {
    const covered = new Set();
    for (const set of SOUND_SETS) {
      if (set.contrast !== 'initial') continue;
      // Initial-contrast ids are '<init>-<init>' (e.g. 'zh-ch', 's-sh', 'm-n').
      for (const initial of set.id.split('-')) covered.add(initial);
    }
    const missing = INITIALS.filter((i) => !covered.has(i));
    expect(missing, `initials with no contrast pair: ${missing.join(', ')}`).toEqual([]);
  });
});

describe('TONE_PAIRS integrity', () => {
  it('has unique ids', () => {
    const ids = TONE_PAIRS.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('ids are lowercase tone-stripped ascii', () => {
    for (const p of TONE_PAIRS) expect(p.id).toMatch(/^[a-z]+$/);
  });

  it('each pattern string matches the pinyin’s actual citation tones', () => {
    for (const p of TONE_PAIRS) {
      expect(patternFromPinyin(p.pinyin), `${p.hanzi} (${p.pinyin})`).toBe(p.pattern);
    }
  });

  it('covers all 20 tone patterns (first 1–4 × second 1–4 or neutral)', () => {
    const expected = [];
    for (const first of [1, 2, 3, 4]) {
      for (const second of [1, 2, 3, 4, 0]) expected.push(`${first}-${second}`);
    }
    const present = new Set(TONE_PAIRS.map((p) => p.pattern));
    const missing = expected.filter((pat) => !present.has(pat));
    expect(missing, `uncovered patterns: ${missing.join(', ')}`).toEqual([]);
    // No stray patterns outside the 20.
    for (const pat of present) expect(expected).toContain(pat);
  });

  it('only 3-3 words are flagged sandhi', () => {
    for (const p of TONE_PAIRS) {
      if (p.sandhi) expect(p.pattern).toBe('3-3');
    }
  });

  it('PAIR_PATTERNS is the distinct set of TONE_PAIRS patterns', () => {
    expect(PAIR_PATTERNS).toEqual([...new Set(TONE_PAIRS.map((p) => p.pattern))]);
    expect(PAIR_PATTERNS.length).toBe(20);
  });
});

describe('CONTOUR / patternLabel', () => {
  it('CONTOUR names all five tones incl. neutral', () => {
    expect(CONTOUR).toMatchObject({
      0: 'neutral', 1: 'high', 2: 'rising', 3: 'dipping', 4: 'falling',
    });
  });

  it('patternLabel maps a pattern to contour names', () => {
    expect(patternLabel('3-4')).toBe('dipping + falling');
    expect(patternLabel('1-0')).toBe('high + neutral');
    expect(patternLabel('2-2')).toBe('rising + rising');
  });

  it('patternArrows matches Sounds map marks', () => {
    expect(patternArrows('4-2')).toBe('↘ ↗');
    expect(patternArrows('4-3')).toBe('↘ ↺');
    expect(patternArrows('1-0')).toBe('→ ·');
    expect(patternArrows('3-3', { spoken: true })).toBe('↗ ↺');
  });
});
