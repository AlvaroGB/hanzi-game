import { describe, expect, it } from 'vitest';
import { assembleWordChars, canRenderStudyMode, modeToSkill } from './Study.jsx';
import { getDrill, isDrillUnlocked } from './drills.js';

describe('assembleWordChars', () => {
  it('gates single-character words', () => {
    expect(assembleWordChars({ hanzi: '猫' })).toBeNull();
    expect(assembleWordChars({ hanzi: '我' })).toBeNull();
  });

  it('returns graphemes for multi-char compounds', () => {
    expect(assembleWordChars({ hanzi: '朋友' })).toEqual(['朋', '友']);
    expect(assembleWordChars({ hanzi: '图书馆' })).toEqual(['图', '书', '馆']);
  });

  it('is the render gate for assemble-word', () => {
    expect(canRenderStudyMode({ hanzi: '朋友', id: '朋友', english: 'friend', type: 'noun' }, 'assemble-word')).toBe(true);
    expect(canRenderStudyMode({ hanzi: '猫', id: '猫', english: 'cat', type: 'noun' }, 'assemble-word')).toBe(false);
  });
});

describe('assemble-word drill registry', () => {
  it('grades production and unlocks after dictation', () => {
    const d = getDrill('assemble-word');
    expect(d).toBeTruthy();
    expect(d.mode).toBe('assemble-word');
    expect(modeToSkill(d.mode)).toBe('production');
    expect(isDrillUnlocked(d, 119)).toBe(false);
    expect(isDrillUnlocked(d, 120)).toBe(true);
  });
});
