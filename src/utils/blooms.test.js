import { describe, it, expect } from 'vitest';
import { addBloom, splitAdded } from './blooms.js';

// Build a steps array of N growing sentences for a given opener.
const steps = (...hanzis) => hanzis.map((h, i) => ({
  hanzi: h, pinyin: '', english: '', added: i === 0 ? h : h, newWords: [],
}));

describe('addBloom (pure merge)', () => {
  it('ignores sessions that never grew past the seed sentence', () => {
    const out = addBloom({}, '狗', steps('我有狗。'), 1000);
    expect(out).toEqual({});
  });

  it('ignores empty / malformed input', () => {
    expect(addBloom({}, '', steps('a', 'ab'), 1)).toEqual({});
    expect(addBloom({}, '狗', null, 1)).toEqual({});
    expect(addBloom({}, '狗', [], 1)).toEqual({});
  });

  it('saves a grown session under the seed id, most-recent first', () => {
    const out = addBloom({}, '狗', steps('我有狗。', '我有一只狗。'), 1000);
    expect(out['狗']).toHaveLength(1);
    expect(out['狗'][0]).toEqual({ ts: 1000, steps: steps('我有狗。', '我有一只狗。') });
  });

  it('replaces the same session (same opener) when the new reach is deeper', () => {
    let s = addBloom({}, '狗', steps('我有狗。', '我有一只狗。'), 1000);
    s = addBloom(s, '狗', steps('我有狗。', '我有一只狗。', '我有一只狗，它叫小白。'), 2000);
    expect(s['狗']).toHaveLength(1);
    expect(s['狗'][0].steps).toHaveLength(3);
    expect(s['狗'][0].ts).toBe(2000);
  });

  it('keeps the deeper saved bloom when a shallower re-attempt of the same session arrives', () => {
    let s = addBloom({}, '狗', steps('我有狗。', '我有一只狗。', '我有一只狗，它叫小白。'), 1000);
    const before = s;
    s = addBloom(s, '狗', steps('我有狗。', '我有一只狗。'), 2000);
    expect(s).toBe(before); // unchanged reference — nothing saved
    expect(s['狗'][0].steps).toHaveLength(3);
  });

  it('keeps distinct sessions (different openers) as separate entries, newest first', () => {
    let s = addBloom({}, '狗', steps('我有狗。', '我有一只狗。'), 1000);
    s = addBloom(s, '狗', steps('那是狗。', '那是一只大狗。'), 2000);
    expect(s['狗']).toHaveLength(2);
    expect(s['狗'][0].steps[0].hanzi).toBe('那是狗。'); // newest first
    expect(s['狗'][1].steps[0].hanzi).toBe('我有狗。');
  });

  it('caps a word at 8 sessions, dropping the oldest', () => {
    let s = {};
    for (let i = 0; i < 10; i++) {
      s = addBloom(s, '狗', steps(`开${i}。`, `开${i}长。`), i);
    }
    expect(s['狗']).toHaveLength(8);
    expect(s['狗'][0].steps[0].hanzi).toBe('开9。'); // newest
    expect(s['狗'][7].steps[0].hanzi).toBe('开2。'); // oldest survivor
  });

  it('does not mutate the input store', () => {
    const input = {};
    const out = addBloom(input, '狗', steps('我有狗。', '我有一只狗。'), 1);
    expect(input).toEqual({});
    expect(out).not.toBe(input);
  });
});

describe('splitAdded', () => {
  it('treats a step-0 sentence (added === whole) as all-new', () => {
    expect(splitAdded('我有一只狗。', '我有一只狗。')).toEqual({ before: '', mid: '我有一只狗。', after: '' });
  });

  it('splits an appended clause at the end', () => {
    const r = splitAdded('我有一只狗，它叫小白。', '，它叫小白');
    expect(r.before).toBe('我有一只狗');
    expect(r.mid).toBe('，它叫小白');
    expect(r.after).toBe('。');
  });

  it('falls back to all-mid when the added span is not found', () => {
    expect(splitAdded('我有一只狗。', '不见了')).toEqual({ before: '', mid: '我有一只狗。', after: '' });
  });

  it('handles empty hanzi gracefully', () => {
    expect(splitAdded('', '')).toEqual({ before: '', mid: '', after: '' });
  });
});
