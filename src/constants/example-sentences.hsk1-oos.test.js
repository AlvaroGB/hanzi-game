import { describe, expect, it } from 'vitest';
import vocab from '../hsk-vocabulary.json';
import sentences from '../example-sentences.json';
import {
  SENTENCE_LEVEL_GLUE_CHARS,
  extraScopeChars,
  hsk13CharSet,
} from './sentenceLevelGlue.js';

const byId = new Map(vocab.map((v) => [v.id, v]));
const hskChars = hsk13CharSet(vocab);

describe('HSK1 example sentences stay inside HSK 1–3 chars', () => {
  it('treats documented glue as allowed and flags a real extra-scope char', () => {
    expect(SENTENCE_LEVEL_GLUE_CHARS.has('之')).toBe(true);
    expect(extraScopeChars('我们之间。', { headwordHanzi: '我们', hskChars })).toEqual([]);
    expect(extraScopeChars('我弟弟很喜欢踢球。', { headwordHanzi: '弟弟', hskChars })).toEqual(['踢']);
  });

  it('fails any HSK1 sentence that adds a non-HSK1–3 char except documented glue', () => {
    const offenders = [];
    for (const [id, list] of Object.entries(sentences)) {
      const head = byId.get(id);
      if (!head || head.hsk !== 1) continue;
      for (const s of list) {
        const extra = extraScopeChars(s.zh, { headwordHanzi: head.hanzi, hskChars });
        if (extra.length) offenders.push(`${id}: ${s.zh} [${extra.join('')}]`);
      }
    }
    expect(offenders, offenders.join('\n')).toEqual([]);
  });
});
