/* @vitest-environment jsdom */
import { afterEach, describe, expect, it } from 'vitest';
import { VOCAB_BY_ID } from '../constants/vocabData.js';
import sentenceVocab from '../constants/sentence-vocab.json';
import sentences from '../example-sentences.json';
import { __setLoadedSentenceVocabForTest } from '../utils/sentenceVocab.js';
import { groundedExamples } from './Study.jsx';

afterEach(() => {
  __setLoadedSentenceVocabForTest(null);
});

const HEAD = '长_long';
const FIRST = sentences[HEAD][0];

/** Index rows for one example-sentences headword (`长_long|0`, …). */
function entriesFor(headword) {
  return Object.entries(sentenceVocab.s).filter(([key]) => key.startsWith(`${headword}|`));
}

describe('groundedExamples — any studied sense of a form', () => {
  it('returns a 长_long sentence even though the index also lists 长_grow', () => {
    const word = VOCAB_BY_ID[HEAD];
    expect(word?.hanzi).toBe('长');
    __setLoadedSentenceVocabForTest(sentenceVocab.s);

    const rows = entriesFor(HEAD);
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.some(([, [ids]]) => ids.includes('长_grow'))).toBe(true);

    // 长_long, plus every id in those rows whose hanzi is not 长. 长_grow stays out.
    const studiedIds = new Set([HEAD]);
    for (const [, [ids]] of rows) {
      for (const id of ids) {
        expect(VOCAB_BY_ID[id], id).toBeTruthy();
        if (VOCAB_BY_ID[id].hanzi !== '长') studiedIds.add(id);
      }
    }
    expect(studiedIds.has('长_grow')).toBe(false);

    expect(groundedExamples(word, studiedIds).length).toBeGreaterThanOrEqual(1);
  });

  it('accepts one studied sense of a companion and rejects when none of that form is studied', () => {
    const word = VOCAB_BY_ID[HEAD];
    for (const id of ['头_head', '头_measure', '长_long', '长_grow']) {
      expect(VOCAB_BY_ID[id], id).toBeTruthy();
    }
    __setLoadedSentenceVocabForTest({
      '长_long|0': [['头_head', '头_measure', '长_long', '长_grow'], 0],
    });

    const knownHead = groundedExamples(word, new Set(['头_head']));
    expect(knownHead).toContain(FIRST);

    const noHeadSense = groundedExamples(word, new Set());
    expect(noHeadSense).not.toContain(FIRST);
  });

  it('still rejects a sentence when unknownCount is above zero', () => {
    const word = VOCAB_BY_ID[HEAD];
    __setLoadedSentenceVocabForTest({
      '长_long|0': [['头_head', '头_measure', '长_long', '长_grow'], 1],
    });
    const studied = new Set(['头_head', '头_measure', '长_long', '长_grow']);
    expect(groundedExamples(word, studied)).not.toContain(FIRST);
  });
});
