import { describe, it, expect } from 'vitest';
// The Tea House system-prompt builder lives in the serverless module; it is a
// pure function (no fetch at import time), so we can unit-test the constructed
// prompt from here — where the vitest `include` glob (src/**) actually runs.
import { buildSystemPrompt, sanitizeYunContent } from '../../api/_ai/chat.js';

// Minimal well-formed vocabContext (the shape buildVocabContext returns).
const baseCtx = (over = {}) => ({
  hskLevel: 1,
  studiedCount: 5,
  knownWords: ['我', '好', '你'],
  weakWords: [],
  recentWords: ['我', '好'],
  todaysWords: [],
  knownBySkill: {},
  productionReady: [],
  recognizeNotProduce: [],
  listeningLabel: 'developing',
  studentFacts: [],
  ...over,
});

describe('buildSystemPrompt — STUDIED TODAY block', () => {
  it('includes the studied-today section with the words when the slice is non-empty', () => {
    const prompt = buildSystemPrompt(baseCtx({ todaysWords: ['吃', '喝'] }), null);
    expect(prompt).toContain('STUDIED TODAY');
    expect(prompt).toContain('吃、喝');
    // Instruction keeps Yun inside the learner's difficulty constraints.
    expect(prompt).toMatch(/HSK 1–3/);
  });

  it('omits the studied-today section entirely when the slice is empty', () => {
    const prompt = buildSystemPrompt(baseCtx({ todaysWords: [] }), null);
    expect(prompt).not.toContain('STUDIED TODAY');
  });

  it('omits the section when todaysWords is undefined (graceful)', () => {
    const ctx = baseCtx();
    delete ctx.todaysWords;
    const prompt = buildSystemPrompt(ctx, null);
    expect(prompt).not.toContain('STUDIED TODAY');
  });
});

// Bug 11: knownBySkill (raw per-skill mature counts) used to be destructured but
// never emitted. The decision was to drop it — the model already gets the
// *actionable* derivations of those counts (listeningLabel, productionReady,
// recognizeNotProduce) via the SKILL-DIMENSION AWARENESS block, so raw numbers
// would only add tokens. These guard that the derived signals stay wired and that
// no raw count leaks into the prompt, AND that an absent knownBySkill never crashes.
describe('buildSystemPrompt — skill-dimension calibration (Bug 11)', () => {
  it('emits the derived production-ready / recognise-not-produce lists, not raw counts', () => {
    const prompt = buildSystemPrompt(baseCtx({
      productionReady: ['吃', '喝'],
      recognizeNotProduce: ['茶'],
      listeningLabel: 'strong',
      knownBySkill: { recall: 99, production: 42, listening: 17 },
    }), null);
    expect(prompt).toContain('SKILL-DIMENSION AWARENESS');
    expect(prompt).toContain('吃、喝');            // production-ready list surfaces
    expect(prompt).toContain('茶');                // recognise-not-produce surfaces
    expect(prompt).toContain('you can speak at a natural pace'); // strong-listening branch
    // No raw knownBySkill counts leak into the prompt.
    expect(prompt).not.toContain('99');
    expect(prompt).not.toContain('42');
  });

  it('builds fine when knownBySkill is absent (no destructuring dependency)', () => {
    const ctx = baseCtx();
    delete ctx.knownBySkill;
    expect(() => buildSystemPrompt(ctx, null)).not.toThrow();
    const prompt = buildSystemPrompt(ctx, null);
    expect(prompt).toContain('STUDENT VOCABULARY CONTEXT');
  });
});

describe('sanitizeYunContent', () => {
  it('keeps pure Chinese replies intact', () => {
    expect(sanitizeYunContent('你好！今天怎么样？')).toBe('你好！今天怎么样？');
  });

  it('does not wipe Chinese when residual braces/meta leak in', () => {
    const s = sanitizeYunContent('好的 {\"score\":1} 你呢？');
    expect(s).toContain('好的');
    expect(s).toContain('你呢');
    expect(s).not.toMatch(/[{}]/);
  });

  it('coerces rare array-shaped content', () => {
    expect(sanitizeYunContent(['你', '好'])).toBe('你好');
  });
});

describe('buildSystemPrompt — still includes core rules without persona', () => {
  it('includes conversation rules and vocab context', () => {
    const prompt = buildSystemPrompt(baseCtx(), null);
    expect(prompt).toContain('CONVERSATION RULES');
    expect(prompt).toContain('WHO YOU ARE');
    expect(prompt).toContain('STUDENT VOCABULARY CONTEXT');
  });
});
