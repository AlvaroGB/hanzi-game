// The Study runner interleaves drill types (Smart Mix), so after a card is
// revealed the Again/Hard/Good/Easy row alone doesn't say WHICH dimension is being
// rated. ratingQuestion(mode) supplies the quiet context line above that row.
//
// These tests pin two things: (1) the lookup is TOTAL — every mode returns a real
// prompt, never undefined; and (2) it COVERS every reveal+rate mode — i.e. every
// mode that reaches the ratings grid (not intro, not self-graded) has an explicit,
// non-fallback prompt. Derived from the exported MODE_LABEL + SELF_GRADED_MODES so
// adding a new reveal+rate mode without a prompt fails here instead of shipping a
// generic line.
import { describe, expect, it } from 'vitest';

import { MODE_LABEL, SELF_GRADED_MODES, ratingQuestion, ratingQuestionParts } from './Study.jsx';

// Reveal+rate modes = every known card mode that isn't self-graded. These are the
// only modes that render the Again/Hard/Good/Easy row after reveal.
// bloom-taste is a Smart Mix cameo that advances itself (cardOwnsAdvance);
// it never shows the Again/Hard/Good/Easy row. meet-check (quick check after
// new words, meetCheck.js) is an internal MC mode that also owns its advance.
const revealRateModes = Object.keys(MODE_LABEL).filter(
  (m) => !SELF_GRADED_MODES.has(m) && m !== 'bloom-taste' && m !== 'meet-check',
);

describe('ratingQuestion', () => {
  it('gives every reveal+rate mode an explicit, non-fallback prompt', () => {
    for (const mode of revealRateModes) {
      const q = ratingQuestion(mode);
      expect(q, `missing prompt for reveal+rate mode "${mode}"`).toBeTruthy();
      expect(q).not.toBe(ratingQuestion('__no_such_mode__'));
    }
  });

  it('keeps every prompt short and phrased as a self-assessment question', () => {
    for (const mode of revealRateModes) {
      const q = ratingQuestion(mode);
      expect(q.length, `prompt too long for "${mode}": ${q}`).toBeLessThanOrEqual(40);
      expect(q.endsWith('?')).toBe(true);
    }
  });

  it('is total — an unknown mode still returns a sensible fallback', () => {
    expect(ratingQuestion('nope')).toBe('How well did you know it?');
    expect(ratingQuestion(undefined)).toBe('How well did you know it?');
  });

  it('names the assessed dimension for representative modes', () => {
    expect(ratingQuestion('recall')).toMatch(/meaning/i);
    expect(ratingQuestion('listening')).toMatch(/ear/i);
    expect(ratingQuestion('writing')).toMatch(/stroke order/i);
    expect(ratingQuestion('production')).toMatch(/say/i);
    expect(ratingQuestion('radical-quiz')).toMatch(/radical/i);
    expect(ratingQuestion('grammar')).toMatch(/pattern/i);
    expect(ratingQuestion('grammar')).not.toMatch(/read/i);
    // "produce" was jargon for a general audience — the recall-produce prompt is
    // now the plainer "remember the word".
    expect(ratingQuestion('recall-produce')).toMatch(/remember/i);
    expect(ratingQuestion('recall-produce')).not.toMatch(/produce/i);
  });

  describe('segment shape (pre / key / post)', () => {
    it('gives every reveal+rate mode a highlightable key word, and the parts join to the total', () => {
      for (const mode of revealRateModes) {
        const { pre, key, post } = ratingQuestionParts(mode);
        // The key is the assessed-dimension word the UI colours in the mode tint —
        // it must be a real, non-empty fragment.
        expect(key, `empty key for "${mode}"`).toBeTruthy();
        expect(typeof key).toBe('string');
        // pre + key + post must reconstruct exactly what ratingQuestion() returns,
        // so colouring the key never changes the sentence the reader sees.
        expect(`${pre}${key}${post}`).toBe(ratingQuestion(mode));
      }
    });

    it('falls back to a segmented sensible default for unknown modes', () => {
      const { pre, key, post } = ratingQuestionParts('__nope__');
      expect(key).toBeTruthy();
      expect(`${pre}${key}${post}`).toBe('How well did you know it?');
    });
  });
});
