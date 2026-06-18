import { describe, it, expect } from 'vitest';
import { segmentSentence, analyzeSentence } from './segmentSentence.js';
import { HANZI_TO_IDS, VOCAB_BY_ID } from '../constants/vocabData.js';

const texts = (tokens) => tokens.map(t => t.text);

describe('segmentSentence', () => {
  it('segments a simple sentence into vocab words and punctuation', () => {
    const tokens = segmentSentence('我在这儿。');
    expect(texts(tokens)).toEqual(['我', '在', '这儿', '。']);
    expect(tokens[2]).toMatchObject({ type: 'word' });
    expect(tokens[3]).toMatchObject({ type: 'punct' });
  });

  it('prefers the longest match over shorter prefixes', () => {
    // 中学生 is a single HSK-1 entry; greedy match must not split it into 中 + 学生
    const tokens = segmentSentence('他是中学生。');
    expect(texts(tokens)).toContain('中学生');
    expect(texts(tokens)).not.toContain('学生');
  });

  it('attaches all vocab IDs for multi-meaning surface forms', () => {
    const tokens = segmentSentence('块');
    expect(tokens).toHaveLength(1);
    expect(tokens[0].type).toBe('word');
    expect(tokens[0].vocabIds.length).toBeGreaterThanOrEqual(1);
    expect(tokens[0].vocabIds.every(id => VOCAB_BY_ID[id])).toBe(true);
  });

  it('marks out-of-vocab CJK characters as unknown', () => {
    const tokens = segmentSentence('我犇');
    expect(tokens[0].type).toBe('word');
    expect(tokens[1]).toMatchObject({ text: '犇', type: 'unknown' });
  });

  it('merges consecutive non-CJK characters into one punct token', () => {
    const tokens = segmentSentence('好... ok!');
    expect(tokens).toHaveLength(2);
    expect(tokens[1]).toMatchObject({ text: '... ok!', type: 'punct' });
  });

  it('handles empty and nullish input', () => {
    expect(segmentSentence('')).toEqual([]);
    expect(segmentSentence(null)).toEqual([]);
  });
});

describe('analyzeSentence', () => {
  it('computes level as the max HSK across words', () => {
    const { level, fullyCovered } = analyzeSentence('我在这儿。');
    expect(level).toBe(1);
    expect(fullyCovered).toBe(true);
  });

  it('reports unknown characters and breaks full coverage', () => {
    const { unknown, fullyCovered } = analyzeSentence('我犇');
    expect(unknown).toEqual(['犇']);
    expect(fullyCovered).toBe(false);
  });

  it('covers the vast majority of the example-sentence corpus', async () => {
    const { default: EXAMPLE_SENTENCES } = await import('../example-sentences.json');
    let total = 0;
    let covered = 0;
    for (const sentences of Object.values(EXAMPLE_SENTENCES)) {
      for (const s of sentences) {
        total++;
        if (analyzeSentence(s.zh).fullyCovered) covered++;
      }
    }
    expect(total).toBeGreaterThan(4000);
    // Sanity floor — some sentences legitimately use names/rare chars
    expect(covered / total).toBeGreaterThan(0.8);
  });
});

describe('vocab lookup integrity', () => {
  it('every HANZI_TO_IDS key resolves to existing vocab entries', () => {
    for (const [hanzi, ids] of Object.entries(HANZI_TO_IDS)) {
      for (const id of ids) {
        expect(VOCAB_BY_ID[id], `missing vocab for ${hanzi} -> ${id}`).toBeTruthy();
      }
    }
  });
});
