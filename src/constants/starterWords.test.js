import { describe, expect, it } from 'vitest';

import vocab from '../hsk-vocabulary.json';
import { STARTER_WORD_IDS } from './starterWords.js';

const byId = new Map(vocab.map((entry) => [entry.id, entry]));

describe('STARTER_WORD_IDS', () => {
  it('has a sensible size for the newcomer bucket (~30-40)', () => {
    expect(STARTER_WORD_IDS.length).toBeGreaterThanOrEqual(30);
    expect(STARTER_WORD_IDS.length).toBeLessThanOrEqual(40);
  });

  it('contains no duplicate ids', () => {
    const unique = new Set(STARTER_WORD_IDS);
    expect(unique.size).toBe(STARTER_WORD_IDS.length);
  });

  it('every id resolves to a real vocab entry', () => {
    const missing = STARTER_WORD_IDS.filter((id) => !byId.has(id));
    expect(missing).toEqual([]);
  });

  it('every entry is HSK level 1', () => {
    const wrongLevel = STARTER_WORD_IDS
      .map((id) => byId.get(id))
      .filter((entry) => entry && entry.hsk !== 1)
      .map((entry) => `${entry.id} (hsk ${entry.hsk})`);
    expect(wrongLevel).toEqual([]);
  });
});
