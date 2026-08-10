import { describe, it, expect, beforeEach } from 'vitest';
import { annotateTaleLine, taleCharKnownShare, taleCharStats } from './taleCharHighlight.js';
import { clearCharLedgerForTests } from './charLedger.js';
import { VOCAB_BY_ID } from '../constants/vocabData.js';

const idFor = (char) => Object.keys(VOCAB_BY_ID).find((id) => VOCAB_BY_ID[id]?.hanzi === char);
const masteredCard = () => ({
  everCorrect: true,
  recall: { repetitions: 8, lastSeen: 1 },
  reading: { repetitions: 7, lastSeen: 1 },
  listening: { repetitions: 7, lastSeen: 1 },
});

beforeEach(() => {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
  };
  clearCharLedgerForTests();
});

describe('annotateTaleLine', () => {
  it('returns empty for empty input', () => {
    expect(annotateTaleLine('')).toEqual([]);
    expect(annotateTaleLine(null)).toEqual([]);
  });

  it('marks punctuation as other', () => {
    const a = annotateTaleLine('你好。');
    expect(a.map((t) => t.ch).join('')).toBe('你好。');
    expect(a[2].status).toBe('other');
  });

  it('defaults hanzi to unknown without ledger', () => {
    const a = annotateTaleLine('你好');
    expect(a.every((t) => t.status === 'unknown')).toBe(true);
  });

  it('derives learned from SRS and respects a learning review mark', () => {
    const ni = idFor('你');
    const a = annotateTaleLine('你好', { [ni]: masteredCard() });
    expect(a[0]).toMatchObject({ ch: '你', status: 'learned' });
    expect(a[1]).toMatchObject({ ch: '好', status: 'unknown' });
  });
});

describe('taleCharKnownShare / taleCharStats', () => {
  const story = {
    sentences: [
      { zh: '你好吗？' },
      { zh: '我很好。' },
    ],
  };

  it('counts unique hanzi', () => {
    const s = taleCharStats(story, {});
    // 你 好 吗 我 很 — 5 unique (好 repeats)
    expect(s.total).toBe(5);
    expect(s.unknown).toBe(5);
    expect(s.learnedShare).toBe(0);
    expect(taleCharKnownShare(story, {})).toBe(0);
  });

  it('raises share when chars reach SRS mastery', () => {
    const srsMap = Object.fromEntries(['你', '好', '我'].map((char) => [idFor(char), masteredCard()]));
    const s = taleCharStats(story, srsMap);
    expect(s.learned).toBe(3);
    expect(s.learnedShare).toBeCloseTo(3 / 5, 5);
    expect(taleCharKnownShare(story, srsMap)).toBeCloseTo(3 / 5, 5);
  });
});
