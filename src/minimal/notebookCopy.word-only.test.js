import { describe, it, expect, vi } from 'vitest';

vi.mock('../example-sentences.json', async () => {
  const { ALL_VOCAB } = await import('../constants/vocabData.js');
  const out = {};
  // Only a word-only "sentence" for every word → nothing valid should be offered.
  for (const w of ALL_VOCAB) out[w.id] = [{ zh: `${w.hanzi}！`, py: '', en: 'x' }];
  return { default: out };
});

import { buildNotebookSession } from './notebookCopy.js';
import { ALL_VOCAB } from '../constants/vocabData.js';
import { newMultiSrsEntry } from '../utils/srs.js';

describe('buildNotebookSession sentence level', () => {
  it('skips examples that only repeat the word', () => {
    const srsMap = {};
    const statusMap = new Map();
    for (const w of ALL_VOCAB) {
      srsMap[w.id] = { ...newMultiSrsEntry(), recall: { ...newMultiSrsEntry().recall, repetitions: 3 } };
      for (const ch of w.hanzi) statusMap.set(ch, 'learning');
    }
    const { items } = buildNotebookSession(srsMap, { statusMap, rng: () => 0.5 });
    console.log("LV", items.map((i) => i.level).join(","));
    expect(items.some((i) => i.level === "char" || i.level === "word")).toBe(true);
    expect(items.filter((i) => i.level === "sentence")).toEqual([]);
  });
});
