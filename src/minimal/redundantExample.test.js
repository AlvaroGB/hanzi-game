import { describe, expect, it } from 'vitest';
import { isWordOnlyExample } from './redundantExample.js';
import sentences from '../example-sentences.json';

describe('isWordOnlyExample', () => {
  it('flags a sentence that just repeats the word', () => {
    expect(isWordOnlyExample('不客气！', '不客气')).toBe(true);
    expect(isWordOnlyExample('不客气', '不客气')).toBe(true);
  });
  it('keeps real sentences and handles empties', () => {
    expect(isWordOnlyExample('谢谢你，不客气。', '不客气')).toBe(false);
    expect(isWordOnlyExample('', '不客气')).toBe(false);
    expect(isWordOnlyExample('你好', '')).toBe(false);
  });
  it('would have filtered at least one stored example', () => {
    const hit = Object.entries(sentences).some(([k, list]) =>
      (list || []).some((s) => isWordOnlyExample(s?.zh, k)));
    expect(hit).toBe(true);
  });
});

describe('corpusExamplesForHanzi (grammar fallback)', () => {
  it('never returns a sentence that only repeats the word', async () => {
    const { corpusExamplesForHanzi } = await import('./Study.jsx');
    const keys = Object.entries(sentences)
      .filter(([k, list]) => (list || []).some((s) => isWordOnlyExample(s?.zh, k)))
      .map(([k]) => k);
    expect(keys.length).toBeGreaterThan(0);
    for (const k of keys.slice(0, 50)) {
      const out = corpusExamplesForHanzi(k, 50, []);
      expect(out.some((s) => isWordOnlyExample(s.zh, k))).toBe(false);
    }
  });
});
