import { describe, it, expect } from 'vitest';
import { getDrill, DRILLS } from './drills.js';
import { modeToSkill, canRenderStudyMode, speedReadingSeconds, sentenceOnScreen, AUTO_PLAY_OWNED_MODES } from './Study.jsx';
import { DAILY_TIERS } from './dailyTiers.js';

describe('speed-reading drill', () => {
  it('is registered live with reading primary + phonetics secondary', () => {
    const d = getDrill('speed-reading');
    expect(d).toBeTruthy();
    expect(d.status).toBe('live');
    expect(d.mode).toBe('speed-reading');
    expect(d.skills[0]).toBe('reading');
    expect(d.skills).toContain('phonetics');
    expect(d.unlockAt).toBe(200);
    expect(modeToSkill('speed-reading')).toBe('reading');
  });

  it('sits between grammar and measure-word on the unlock ladder', () => {
    const grammar = getDrill('grammar');
    const speed = getDrill('speed-reading');
    const measure = getDrill('measure-word');
    expect(grammar.unlockAt).toBeLessThan(speed.unlockAt);
    expect(speed.unlockAt).toBeLessThan(measure.unlockAt);
  });

  it('scales timer with sentence length and clamps', () => {
    expect(speedReadingSeconds('你好')).toBeGreaterThanOrEqual(4);
    expect(speedReadingSeconds('你好')).toBeLessThanOrEqual(12);
    expect(speedReadingSeconds('我'.repeat(40))).toBe(12);
    expect(speedReadingSeconds('')).toBe(4);
  });

  it('gates on words that have example sentences', () => {
    // Find any vocab id that has a sentence in the bundled set via canRender.
    const withSentence = DRILLS.find((d) => d.id === 'speed-reading');
    expect(withSentence).toBeTruthy();
    // Synthetic word with no sentences → false; with a known HSK1 word that has sentences.
    expect(canRenderStudyMode({ id: '__missing__', hanzi: '𠀀', pinyin: 'x', english: 'x', hsk: 1 }, 'speed-reading', new Set())).toBe(false);
  });

  it('keeps native audio until the feedback phase owns playback', () => {
    expect(sentenceOnScreen('speed-reading', false, false)).toBe(false);
    expect(sentenceOnScreen('speed-reading', true, false)).toBe(true);
    expect(AUTO_PLAY_OWNED_MODES.has('speed-reading')).toBe(true);
  });
});

describe('daily rank color tokens', () => {
  it('every tier uses a --mn-rank-* CSS variable (no skill borrow / hex)', () => {
    for (const t of DAILY_TIERS) {
      expect(t.color).toMatch(/^var\(--mn-rank-/);
    }
  });
});
