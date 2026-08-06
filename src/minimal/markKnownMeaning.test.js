/* @vitest-environment jsdom */
import { beforeEach, describe, expect, it } from 'vitest';
import { VOCAB_BY_ID } from '../constants/vocabData.js';
import { markKnownMeaning, isWordSeen, loadSnapshot, everStudied } from './data.js';
import { LOCAL_SAVE_UPDATED_EVENT } from '../utils/saveLoad.js';

beforeEach(() => {
  try { localStorage.clear(); } catch { /* */ }
});

describe('markKnownMeaning', () => {
  it('discovers a meaning as Seen without grading SRS', () => {
    const realId = Object.keys(VOCAB_BY_ID).find((k) => VOCAB_BY_ID[k].hsk === 1);
    expect(realId).toBeTruthy();
    expect(isWordSeen(loadSnapshot().srsMap[realId])).toBe(false);
    markKnownMeaning(realId);
    const card = loadSnapshot().srsMap[realId];
    expect(isWordSeen(card)).toBe(true);
    expect(card.introduced).toBe(true);
    expect(card.recall?.repetitions || 0).toBe(0);
    expect(everStudied(card)).toBe(false);
  });

  it('is idempotent and ignores empty ids', () => {
    const realId = Object.keys(VOCAB_BY_ID).find((k) => VOCAB_BY_ID[k].hsk === 1);
    expect(() => markKnownMeaning('')).not.toThrow();
    expect(() => markKnownMeaning(null)).not.toThrow();
    markKnownMeaning(realId);
    markKnownMeaning(realId);
    expect(isWordSeen(loadSnapshot().srsMap[realId])).toBe(true);
  });

  it('fires LOCAL_SAVE_UPDATED_EVENT so Meanings can refresh in-tab', () => {
    const realId = Object.keys(VOCAB_BY_ID).find((k) => VOCAB_BY_ID[k].hsk === 1);
    let fired = 0;
    const on = () => { fired += 1; };
    window.addEventListener(LOCAL_SAVE_UPDATED_EVENT, on);
    markKnownMeaning(realId);
    window.removeEventListener(LOCAL_SAVE_UPDATED_EVENT, on);
    expect(fired).toBeGreaterThan(0);
  });
});
