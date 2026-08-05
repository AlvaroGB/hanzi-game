import { describe, it, expect, beforeAll } from 'vitest';
import { ensureHskLevels, VOCAB_BY_ID } from '../constants/vocabData.js';
import {
  detectWordDetailSections,
  buildWordDetailLayout,
} from './wordDetailPriority.js';

beforeAll(async () => {
  await ensureHskLevels([1, 2, 3]);
});

function wordByHanzi(hanzi) {
  const w = Object.values(VOCAB_BY_ID).find((v) => v.hanzi === hanzi && v.hsk >= 1 && v.hsk <= 3);
  if (!w) throw new Error(`no vocab for ${hanzi}`);
  return w;
}

describe('buildWordDetailLayout', () => {
  it('keeps examples in the spine when present', () => {
    const layout = buildWordDetailLayout({
      examples: true,
      otherMeanings: 0,
      breakdown: 1,
      separable: 0,
      grammar: 0,
      combinations: 5,
      collocations: 0,
      register: 0,
      measure: 0,
      confusables: 0,
      personalConfusions: 0,
      related: 2,
      blooms: 0,
    });
    expect(layout.spine[0]).toBe('examples');
    expect(layout.spine).toContain('breakdown');
    // combinations land in Word web drawer, not spine
    const web = layout.drawers.find((d) => d.id === 'web');
    expect(web?.sections).toContain('combinations');
    expect(layout.spine).not.toContain('combinations');
  });

  it('prefers personal confusions over other meanings in the spine', () => {
    const layout = buildWordDetailLayout({
      examples: true,
      otherMeanings: 2,
      breakdown: 0,
      separable: 0,
      grammar: 0,
      combinations: 0,
      collocations: 0,
      register: 0,
      measure: 0,
      confusables: 0,
      personalConfusions: 3,
      related: 0,
      blooms: 0,
    });
    expect(layout.spine).toContain('personalConfusions');
    expect(layout.spine).not.toContain('otherMeanings');
    const web = layout.drawers.find((d) => d.id === 'web');
    expect(web?.sections).toContain('otherMeanings');
  });

  it('picks separable as the teaching beat over breakdown', () => {
    const layout = buildWordDetailLayout({
      examples: false,
      otherMeanings: 0,
      breakdown: 1,
      separable: 1,
      grammar: 0,
      combinations: 0,
      collocations: 0,
      register: 0,
      measure: 0,
      confusables: 0,
      personalConfusions: 0,
      related: 0,
      blooms: 0,
    });
    expect(layout.spine).toContain('separable');
    expect(layout.spine).not.toContain('breakdown');
    const form = layout.drawers.find((d) => d.id === 'form');
    expect(form?.sections).toContain('breakdown');
  });

  it('omits empty drawers', () => {
    const layout = buildWordDetailLayout({
      examples: true,
      otherMeanings: 0,
      breakdown: 0,
      separable: 0,
      grammar: 0,
      combinations: 0,
      collocations: 0,
      register: 0,
      measure: 0,
      confusables: 0,
      personalConfusions: 0,
      related: 0,
      blooms: 0,
    });
    expect(layout.drawers).toEqual([]);
    expect(layout.spine).toEqual(['examples']);
  });

  it('caps spine at 3 keys', () => {
    const layout = buildWordDetailLayout({
      examples: true,
      otherMeanings: 2,
      breakdown: 1,
      separable: 1,
      grammar: 1,
      combinations: 10,
      collocations: 3,
      register: 2,
      measure: 1,
      confusables: 4,
      personalConfusions: 2,
      related: 5,
      blooms: 1,
    });
    expect(layout.spine.length).toBeLessThanOrEqual(3);
  });
});

describe('detectWordDetailSections', () => {
  it('flags combinations for 学', () => {
    const w = wordByHanzi('学');
    const avail = detectWordDetailSections(w, null, { hasExamples: true });
    expect(avail.examples).toBe(true);
    expect(avail.combinations).toBeGreaterThan(3);
  });

  it('flags separable for 吃饭', () => {
    const w = wordByHanzi('吃饭');
    const avail = detectWordDetailSections(w, null, { hasExamples: false });
    expect(avail.separable).toBe(1);
  });

  it('counts personal confusions bidirectionally', () => {
    const w = wordByHanzi('看');
    const other = wordByHanzi('见');
    const srsMap = {
      [w.id]: { confusedWith: { [other.id]: 2 } },
      [other.id]: { confusedWith: {} },
    };
    const avail = detectWordDetailSections(w, srsMap, { hasExamples: false });
    expect(avail.personalConfusions).toBeGreaterThanOrEqual(1);
  });
});
