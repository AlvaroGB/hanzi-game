/* @vitest-environment node */
// Grammar drill renderability gate — particles/prepositions only.
import { describe, expect, it } from 'vitest';
import { canRenderStudyMode, pickGroundedGrammarExamples } from './Study.jsx';
import PARTICLE_GRAMMAR from '../constants/particleGrammar.js';
import { ALL_VOCAB } from '../constants/vocabData.js';

const particleHanzi = Object.keys(PARTICLE_GRAMMAR)[0];
const particleWord = ALL_VOCAB.find(v => v.hanzi === particleHanzi && v.hsk >= 1 && v.hsk <= 3);
const plainNoun = ALL_VOCAB.find(v =>
  v.hsk === 1
  && v.type === 'noun'
  && ![...v.hanzi].some(ch => PARTICLE_GRAMMAR[ch])
  && v.hanzi.length >= 1
);

describe('canRenderStudyMode grammar', () => {
  it('allows a curated particle headword', () => {
    expect(particleWord).toBeTruthy();
    expect(canRenderStudyMode(particleWord, 'grammar')).toBe(true);
  });

  it('rejects an ordinary noun without particle/prep grammar', () => {
    expect(plainNoun).toBeTruthy();
    expect(canRenderStudyMode(plainNoun, 'grammar')).toBe(false);
  });
});

describe('pickGroundedGrammarExamples', () => {
  it('drops examples whose companions are not yet studied', () => {
    expect(particleWord).toBeTruthy();
    const open = pickGroundedGrammarExamples(particleWord, null);
    const closed = pickGroundedGrammarExamples(particleWord, new Set());
    expect(open.length).toBeGreaterThan(0);
    expect(closed.length).toBeLessThanOrEqual(open.length);
  });
});
