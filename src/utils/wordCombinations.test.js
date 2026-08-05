import { describe, it, expect, beforeAll } from 'vitest';
import { ensureHskLevels } from '../constants/vocabData.js';
import { combinationsFor } from './wordCombinations.js';

beforeAll(async () => {
  await ensureHskLevels([1, 2, 3]);
});

describe('combinationsFor', () => {
  it('finds left-side compounds that start with 学', () => {
    const { startsWith } = combinationsFor('学');
    const hanzi = startsWith.map((w) => w.hanzi);
    expect(hanzi).toContain('学生');
    expect(hanzi).toContain('学习');
    expect(hanzi).toContain('学校');
  });

  it('finds right-side compounds that end with 学', () => {
    const { endsWith } = combinationsFor('学');
    const hanzi = endsWith.map((w) => w.hanzi);
    expect(hanzi).toContain('大学');
    expect(hanzi).toContain('小学');
  });

  it('does not include the headword itself', () => {
    const { startsWith, endsWith } = combinationsFor('学');
    expect(startsWith.every((w) => w.hanzi !== '学')).toBe(true);
    expect(endsWith.every((w) => w.hanzi !== '学')).toBe(true);
  });

  it('returns empty lists for unknown hanzi', () => {
    const empty = combinationsFor('𠀀𠀁');
    expect(empty.startsWith).toEqual([]);
    expect(empty.endsWith).toEqual([]);
  });

  it('respects limit', () => {
    const { startsWith } = combinationsFor('学', { limit: 2 });
    expect(startsWith.length).toBeLessThanOrEqual(2);
  });
});
