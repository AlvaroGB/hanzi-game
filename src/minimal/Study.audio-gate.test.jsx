/* @vitest-environment jsdom */
// Regression guard for the audio-spoiler bug: the R/E/S audio shortcuts (and
// their desktop hint-bar chips) used to fire on EVERY card — including ones where
// hearing the audio hands over the answer the learner must produce/recall. Example:
// a "Say <English> in Chinese" (recall-produce) card where R/S play the Chinese
// answer, or E plays a sentence containing it.
//
// The fix routes both the key handler and the hint bar through a single gate,
// audioRevealsAnswer(mode, revealed, isIntro). These tests pin its contract so the
// two consumers can never drift back apart.
import { describe, expect, it } from 'vitest';

import { audioRevealsAnswer } from './Study.jsx';

describe('audioRevealsAnswer', () => {
  it('gates reveal-gated modes pre-reveal, ungates them after reveal', () => {
    for (const mode of ['production', 'recall-produce', 'cloze', 'speed-reading', 'grammar']) {
      // Pre-reveal: the spoken Chinese IS the hidden answer → gate.
      expect(audioRevealsAnswer(mode, false, false)).toBe(true);
      // After reveal: audio is a legitimate replay aid → available again.
      expect(audioRevealsAnswer(mode, true, false)).toBe(false);
    }
  });

  it('always gates self-grading MC modes that name the answer (no post-reveal phase)', () => {
    // collocation advances on tap — there is no "after reveal" replay window, and
    // its fallback audio speaks the correct fill, so it stays gated throughout.
    // char-pick / assemble-word: English-only prompt — speaking hanzi is the answer.
    for (const mode of ['collocation', 'char-pick', 'assemble-word', 'register', 'lookalike-match']) {
      expect(audioRevealsAnswer(mode, false, false)).toBe(true);
      expect(audioRevealsAnswer(mode, true, false)).toBe(true);
    }
  });

  it('never gates a kept mode — the Chinese is already shown or audio IS the task', () => {
    // recall shows the character; listening/phonetics hearing is the exercise;
    // char-disc shows the pinyin prompt. Audio is not a spoiler.
    for (const mode of ['recall', 'reading', 'listening', 'phonetics', 'char-disc', 'antonym', 'context']) {
      expect(audioRevealsAnswer(mode, false, false)).toBe(false);
      expect(audioRevealsAnswer(mode, true, false)).toBe(false);
    }
  });

  it('never gates intro/teach cards — they show the full word', () => {
    // Even a normally reveal-gated mode is safe on its first-encounter teach card.
    expect(audioRevealsAnswer('recall-produce', false, true)).toBe(false);
    expect(audioRevealsAnswer('cloze', false, true)).toBe(false);
    expect(audioRevealsAnswer('collocation', false, true)).toBe(false);
  });
});
