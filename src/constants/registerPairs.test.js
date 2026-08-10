// Data-integrity guards for the Register drill's content pool.
//
// The Register drill asks "which word actually fits here?" — so every item must
// be authored so that exactly one option is defensible. These tests can't judge
// native-speaker acceptability, but they DO pin the mechanical invariants that
// make an item renderable and honest:
//   - anchor + every option is a real HSK 1–3 headword in hsk-vocabulary.json
//   - the anchor is the correct answer (that's how the drill attaches items to
//     a studied word) and the answer is one of the options
//   - the context has exactly one ＿＿ blank and leaks no answer
//   - the context is written entirely in HSK 1–3 vocabulary
//   - no two items reuse the same context
import { describe, expect, it } from 'vitest';

import { REGISTER_PAIRS } from './registerPairs.js';
import vocabAll from '../hsk-vocabulary.json';

const inScope = vocabAll.filter(v => v.hsk >= 1 && v.hsk <= 3);
const SCOPE_HANZI = new Set(inScope.map(v => v.hanzi));
const SCOPE_CHARS = new Set(inScope.flatMap(v => [...v.hanzi]));
const PUNCT = new Set([...'＿，。？！：、“”（）；']);

describe('REGISTER_PAIRS shape', () => {
  it('has a substantial pool spread over many anchors', () => {
    expect(REGISTER_PAIRS.length).toBeGreaterThanOrEqual(50);
    expect(new Set(REGISTER_PAIRS.map(p => p.anchorHanzi)).size).toBeGreaterThanOrEqual(40);
  });

  it.each(REGISTER_PAIRS.map((p, i) => [i, p.anchorHanzi, p]))(
    'item %i (%s) is well-formed',
    (_i, _anchor, p) => {
      expect(SCOPE_HANZI.has(p.anchorHanzi)).toBe(true);
      expect(p.options.length).toBeGreaterThanOrEqual(2);
      expect(p.options.length).toBeLessThanOrEqual(3);
      expect(new Set(p.options).size).toBe(p.options.length);
      for (const o of p.options) expect(SCOPE_HANZI.has(o)).toBe(true);
      expect(p.options).toContain(p.correctHanzi);
      // The drill surfaces an item off its anchor word, so the anchor must be
      // the word the item actually teaches — i.e. the correct answer.
      expect(p.correctHanzi).toBe(p.anchorHanzi);
      expect(p.note.trim().length).toBeGreaterThan(20);
    },
  );

  it.each(REGISTER_PAIRS.map((p, i) => [i, p.anchorHanzi, p]))(
    'item %i (%s) has one blank and stays inside HSK 1–3',
    (_i, _anchor, p) => {
      expect(p.context.match(/＿＿/g)).toHaveLength(1);
      for (const ch of p.context) {
        if (!PUNCT.has(ch)) expect(SCOPE_CHARS.has(ch)).toBe(true);
      }
    },
  );

  it('never reuses a context', () => {
    const contexts = REGISTER_PAIRS.map(p => p.context);
    expect(new Set(contexts).size).toBe(contexts.length);
  });

  it('never leaks a multi-character answer into its own context', () => {
    for (const p of REGISTER_PAIRS) {
      if (p.correctHanzi.length < 2) continue;
      expect(p.context.replace('＿＿', '')).not.toContain(p.correctHanzi);
    }
  });
});
