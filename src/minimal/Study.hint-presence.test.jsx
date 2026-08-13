/* @vitest-environment jsdom */
// Regression guard for the desktop hint-bar PRESENCE gates. The R (word) / E
// (sentence) / S (slow) shortcuts used to advertise on every non-spoiler card —
// including states where the subject isn't drawn yet (a listening card hides its
// word until reveal) or a bare "slow" that never said WHAT it slowed. The fix
// routes both the key handler and the hint-bar chips through three pure helpers so
// the chip and its key can never drift. These pin their contract.
import { describe, expect, it } from 'vitest';

import { wordOnScreen, sentenceOnScreen, slowSubject, WORD_MANUAL_REPLAY_ONLY } from './Study.jsx';

describe('wordOnScreen', () => {
  it('is true on every intro/teach card (the full word is the prompt)', () => {
    for (const mode of ['recall', 'listening', 'cloze', 'phonetics']) {
      expect(wordOnScreen(mode, false, true)).toBe(true);
    }
  });

  it('is true regardless of reveal for word-always modes', () => {
    for (const mode of ['recall', 'char-meaning', 'reading', 'writing', 'context', 'antonym', 'synonym', 'measure-word', 'word-family', 'char-disc']) {
      expect(wordOnScreen(mode, false, false)).toBe(true);
      expect(wordOnScreen(mode, true, false)).toBe(true);
    }
  });

  // Audio-prompt drills whose word is replayable throughout: big speaker / Slow
  // on the front (or MC prompt). Text may wait for reveal; Q/W act on registered
  // audio. Includes Word listening (reveal+rate) — same shell as sentence audio
  // prompts in sentenceOnScreen ALWAYS.
  it('is true throughout for audio-prompt drills whose word is replayable', () => {
    for (const mode of ['phonetics', 'listen-choice', 'dictation', 'listening']) {
      expect(wordOnScreen(mode, false, false)).toBe(true);
      expect(wordOnScreen(mode, true, false)).toBe(true);
    }
  });

  it('tracks reveal for cards that withhold the word until the learner checks', () => {
    for (const mode of ['recall-produce', 'listen-sentence', 'production', 'cloze', 'radical-quiz']) {
      expect(wordOnScreen(mode, false, false)).toBe(false);
      expect(wordOnScreen(mode, true, false)).toBe(true);
    }
  });

  it('keeps grammar answer audio hidden; grammar replays examples after reveal instead', () => {
    expect(wordOnScreen('grammar', false, false)).toBe(false);
    expect(wordOnScreen('grammar', true, false)).toBe(false);
  });

  it('conservatively hides for answer-is-the-word MCs with no isolated headword', () => {
    // number-time/sentence-builder/sentence-shadow are sentence-subject drills;
    // char-pick withholds the character (the learner assembles/picks it).
    for (const mode of ['char-pick', 'assemble-word', 'number-time', 'sentence-builder', 'sentence-shadow']) {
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

  // Audio-prompt / shadow drills: on-screen speaker + Slow the whole card long.
  // TEXT may wait for reveal, but E/R act on registered audio — ALWAYS, not
  // ON_REVEAL (otherwise replay/slow are dead while the learner is still listening).
  it('is true throughout for sentence-audio-prompt drills', () => {
    for (const mode of ['number-time', 'listen-sentence', 'sentence-shadow']) {
      expect(sentenceOnScreen(mode, false, false)).toBe(true);
      expect(sentenceOnScreen(mode, true, false)).toBe(true);
    }
  });

  it('tracks reveal where the sentence lands in the reveal block', () => {
    for (const mode of ['recall', 'recall-produce', 'grammar', 'speed-reading']) {
      expect(sentenceOnScreen(mode, false, false)).toBe(false);
      expect(sentenceOnScreen(mode, true, false)).toBe(true);
    }
    // Intro's example only shows in the reveal too.
    expect(sentenceOnScreen('recall', false, true)).toBe(false);
    expect(sentenceOnScreen('recall', true, true)).toBe(true);
  });

  it('conservatively hides for cards that show no sentence', () => {
    for (const mode of ['char-meaning', 'phonetics', 'antonym', 'writing', 'listen-choice', 'listening', 'dictation']) {
      expect(sentenceOnScreen(mode, false, false)).toBe(false);
      expect(sentenceOnScreen(mode, true, false)).toBe(false);
    }
  });
});

// word-family and char-disc expose Q/W as MANUAL replay (their word is on
// screen), but their headword is an answer OPTION, not a prompt — the generic
// mount auto-play must skip them so they don't auto-voice (unrequested audio +
// a mild spoiler nudge toward a specific tile). This pins that exclusion so it
// can't regress when the modes were added to WORD_ALWAYS_MODES.
describe('WORD_MANUAL_REPLAY_ONLY', () => {
  it('excludes word-family and char-disc from mount auto-play while keeping their word on screen', () => {
    for (const mode of ['word-family', 'char-disc']) {
      expect(WORD_MANUAL_REPLAY_ONLY.has(mode)).toBe(true); // auto-play skips these
      expect(wordOnScreen(mode, false, false)).toBe(true);  // …but Q/W stay live
    }
  });

  it('does NOT exclude genuinely self-voiced or prompt-voiced modes', () => {
    // phonetics/listen-choice/dictation self-voice their own prompt (AUTO_SELF_VOICED);
    // recall/antonym legitimately auto-voice the headword prompt on mount.
    for (const mode of ['phonetics', 'listen-choice', 'dictation', 'antonym']) {
      expect(WORD_MANUAL_REPLAY_ONLY.has(mode)).toBe(false);
    }
    expect(WORD_MANUAL_REPLAY_ONLY.has('recall')).toBe(true);
  });
});

describe('slowSubject', () => {
  it('slows the sentence for sentence-subject drills', () => {
    for (const mode of ['cloze', 'context', 'reading', 'listen-sentence', 'number-time', 'sentence-shadow', 'grammar']) {
      expect(slowSubject(mode, false)).toBe('sentence');
    }
  });

  it('slows the word for word-subject drills, intro cards, and unregistered cards', () => {
    for (const mode of ['recall', 'listening', 'recall-produce', 'char-meaning', 'writing', 'phonetics']) {
      expect(slowSubject(mode, false)).toBe('word');
    }
    // A teach card always slows the new word, whatever its later drill mode is.
    expect(slowSubject('reading', true)).toBe('word');
  });
});
