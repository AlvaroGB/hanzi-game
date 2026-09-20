/* @vitest-environment node */
// Grammar drill renderability gate — particles/prepositions only.
import { describe, expect, it } from 'vitest';
import { canRenderStudyMode, pickGroundedGrammarExamples } from './Study.jsx';
import PARTICLE_GRAMMAR from '../constants/particleGrammar.js';
import PREPOSITION_GRAMMAR from '../constants/prepositionGrammar.js';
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
  it('still shows a teaching example when companions are not yet studied', () => {
    expect(particleWord).toBeTruthy();
    const open = pickGroundedGrammarExamples(particleWord, null);
    const closed = pickGroundedGrammarExamples(particleWord, new Set(), 1);
    expect(open.length).toBeGreaterThan(0);
    expect(closed.length).toBeGreaterThanOrEqual(1);
    expect(closed[0].zh).toBeTruthy();
    expect(closed[0].py).toBeTruthy();
  });

  it('gives every particle and preposition headword at least one example', () => {
    const heads = [...Object.keys(PARTICLE_GRAMMAR), ...Object.keys(PREPOSITION_GRAMMAR)];
    for (const hanzi of heads) {
      const word = { hanzi, id: hanzi };
      const ex = pickGroundedGrammarExamples(word, new Set(), 1);
      expect(ex.length, hanzi).toBeGreaterThanOrEqual(1);
      expect(ex[0].zh, hanzi).toBeTruthy();
    }
  });
});
