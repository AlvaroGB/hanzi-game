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

import { MODE_LABEL, SELF_GRADED_MODES, ratingQuestion } from './Study.jsx';

// Reveal+rate modes = every known card mode that isn't self-graded. These are the
// only modes that render the Again/Hard/Good/Easy row after reveal.
const revealRateModes = Object.keys(MODE_LABEL).filter(m => !SELF_GRADED_MODES.has(m));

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
  });
});
