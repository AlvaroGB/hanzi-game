/* @vitest-environment jsdom */
// Regression guard for the desktop hint-bar PRESENCE gates. The R (word) / E
// (sentence) / S (slow) shortcuts used to advertise on every non-spoiler card —
// including states where the subject isn't drawn yet (a listening card hides its
// word until reveal) or a bare "slow" that never said WHAT it slowed. The fix
// routes both the key handler and the hint-bar chips through three pure helpers so
// the chip and its key can never drift. These pin their contract.
import { describe, expect, it } from 'vitest';

import { wordOnScreen, sentenceOnScreen, slowSubject } from './Study.jsx';

describe('wordOnScreen', () => {
  it('is true on every intro/teach card (the full word is the prompt)', () => {
    for (const mode of ['recall', 'listening', 'cloze', 'phonetics']) {
      expect(wordOnScreen(mode, false, true)).toBe(true);
    }
  });

  it('is true regardless of reveal for word-always modes', () => {
    for (const mode of ['recall', 'char-meaning', 'reading', 'grammar', 'writing', 'context', 'antonym', 'synonym', 'measure-word']) {
      expect(wordOnScreen(mode, false, false)).toBe(true);
      expect(wordOnScreen(mode, true, false)).toBe(true);
    }
  });

  it('tracks reveal for cards that withhold the word until the learner checks', () => {
    for (const mode of ['recall-produce', 'listening', 'listen-sentence', 'production', 'cloze', 'radical-quiz']) {
      expect(wordOnScreen(mode, false, false)).toBe(false);
      expect(wordOnScreen(mode, true, false)).toBe(true);
    }
  });

  it('conservatively hides for audio-prompt / answer-is-the-word MCs', () => {
    for (const mode of ['phonetics', 'char-pick', 'dictation', 'listen-choice', 'number-time', 'sentence-builder', 'sentence-shadow']) {
      expect(wordOnScreen(mode, false, false)).toBe(false);
      expect(wordOnScreen(mode, true, false)).toBe(false);
    }
  });
});

describe('sentenceOnScreen', () => {
  it('is true regardless of reveal where the sentence is the stem', () => {
    for (const mode of ['reading', 'cloze', 'context']) {
      expect(sentenceOnScreen(mode, false, false)).toBe(true);
      expect(sentenceOnScreen(mode, true, false)).toBe(true);
    }
  });

  it('tracks reveal where the sentence lands in the reveal block', () => {
    for (const mode of ['recall', 'recall-produce', 'listening', 'listen-sentence', 'grammar', 'sentence-shadow']) {
      expect(sentenceOnScreen(mode, false, false)).toBe(false);
      expect(sentenceOnScreen(mode, true, false)).toBe(true);
    }
    // Intro's example only shows in the reveal too.
    expect(sentenceOnScreen('recall', false, true)).toBe(false);
    expect(sentenceOnScreen('recall', true, true)).toBe(true);
  });

  it('conservatively hides for cards that show no sentence', () => {
    for (const mode of ['char-meaning', 'phonetics', 'antonym', 'writing', 'number-time']) {
      expect(sentenceOnScreen(mode, false, false)).toBe(false);
      expect(sentenceOnScreen(mode, true, false)).toBe(false);
    }
  });
});

describe('slowSubject', () => {
  it('slows the sentence for sentence-subject drills', () => {
    for (const mode of ['cloze', 'context', 'reading', 'listen-sentence', 'number-time', 'sentence-shadow']) {
      expect(slowSubject(mode, false)).toBe('sentence');
    }
  });

  it('slows the word for word-subject drills, intro cards, and unregistered cards', () => {
    for (const mode of ['recall', 'listening', 'recall-produce', 'char-meaning', 'grammar', 'writing', 'phonetics']) {
      expect(slowSubject(mode, false)).toBe('word');
    }
    // A teach card always slows the new word, whatever its later drill mode is.
    expect(slowSubject('reading', true)).toBe('word');
  });
});
