import { describe, it, expect } from 'vitest';
import HSK_GRAMMAR from './hskGrammar.js';

// Drill grammar cards lead with `summary`: one short sentence stating the rule.
// The full tip stays available on demand, so the summary must stay compact.
describe('grammar rule summaries', () => {
  it('every rule has a non-empty one-sentence summary of at most 110 characters', () => {
    expect(HSK_GRAMMAR.length).toBeGreaterThan(100);
    const bad = HSK_GRAMMAR.filter((r) => {
      const s = typeof r.summary === 'string' ? r.summary.trim() : '';
      return !s || s.length > 110;
    }).map((r) => r.id);
    expect(bad).toEqual([]);
  });

  it('summaries are unique per rule', () => {
    const seen = new Map();
    for (const r of HSK_GRAMMAR) {
      expect(seen.has(r.summary), `${r.id} duplicates ${seen.get(r.summary)}`).toBe(false);
      seen.set(r.summary, r.id);
    }
  });
});
