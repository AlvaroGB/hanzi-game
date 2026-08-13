import { describe, expect, it } from 'vitest';
import {
  cardJobFor,
  cardJobChanged,
  bloomTasteFor,
  pickBloomTasteSeed,
} from './cardJob.js';

describe('cardJobFor', () => {
  it('names teach cards Meet, not Recall', () => {
    expect(cardJobFor('recall', { teach: true }).id).toBe('meet');
    expect(cardJobFor('listening', { teach: true }).chip).toBe('Meet');
  });

  it('keeps char-discover on Hand even during the meet sitting', () => {
    expect(cardJobFor('char-discover', { teach: true }).id).toBe('hand');
  });

  it('maps listening to Ear and production to Say', () => {
    expect(cardJobFor('listening').id).toBe('hear');
    expect(cardJobFor('listen-choice').chip).toBe('Ear');
    expect(cardJobFor('production').id).toBe('say');
    expect(cardJobFor('writing').id).toBe('hand');
    expect(cardJobFor('bloom-taste').id).toBe('grow');
  });
});

describe('cardJobChanged', () => {
  it('is true when Smart Mix switches sports', () => {
    expect(cardJobChanged('recall', 'listening')).toBe(true);
    expect(cardJobChanged('listening', 'listen-sentence')).toBe(false);
    expect(cardJobChanged('recall', 'recall', { prevTeach: true, nextTeach: false })).toBe(true);
  });
});

describe('bloom taste', () => {
  it('grows 你 into 你好', () => {
    expect(bloomTasteFor({ hanzi: '你', id: '你' }).grown).toBe('你好');
    expect(pickBloomTasteSeed([{ hanzi: '茶', id: '茶' }, { hanzi: '你', id: '你' }]).hanzi).toBe('你');
  });
});
