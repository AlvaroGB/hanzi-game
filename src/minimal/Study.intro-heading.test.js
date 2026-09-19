import { describe, expect, it } from 'vitest';
import { introCardNote } from './Study.jsx';

describe('introCardNote', () => {
  const t = (s) => s;
  const thankYou = { hanzi: '谢谢', english: 'thank you' };

  it('calls a multi-character first word a word, not a character', () => {
    expect(introCardNote({ word: thankYou, showForm: false, revealed: false, t }))
      .toBe('Listen first. Then meet the word.');
    expect(introCardNote({ word: thankYou, showForm: true, revealed: false, t }))
      .toBe('This is the word. Next: what it means.');
    expect(introCardNote({ word: thankYou, showForm: true, revealed: true, t }))
      .not.toMatch(/character/i);
  });

  it('keeps character language for a char-focus meet', () => {
    expect(introCardNote({
      word: { hanzi: '你', english: 'you' },
      charFocus: true,
      t,
    })).toMatch(/character/i);
  });
});
